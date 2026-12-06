package com.romatur.woodland.review

import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class OwnedAssetStoreTest {
  @get:Rule val directory = TemporaryFolder()

  @Test fun quotaRefusesNewDataWithoutDeletingExistingFiles() {
    val existing = directory.newFile("photo_existing.jpg").apply { writeBytes(ByteArray(7)) }
    val target = directory.root.resolve("photo_new.jpg")
    val store = OwnedAssetStore(directory.root, 10L) { it.endsWith(".jpg") }

    assertThrows(AssetStorageFull::class.java) {
      store.write(target) { it.write(ByteArray(4)) }
    }
    assertTrue(existing.isFile)
    assertFalse(target.exists())
    assertEquals(listOf(existing.name), directory.root.list()!!.toList())

    store.write(target) { it.write(ByteArray(3)) }
    assertEquals(3L, target.length())
  }

  @Test fun failedWriteLeavesNoPartialFile() {
    val target = directory.root.resolve("report.pdf")
    val store = OwnedAssetStore(directory.root, 10L) { it.endsWith(".pdf") }

    assertThrows(IllegalStateException::class.java) {
      store.write(target) {
        it.write(ByteArray(2))
        error("simulated export failure")
      }
    }
    assertFalse(target.exists())
    assertTrue(directory.root.list()!!.isEmpty())
  }

  @Test fun repeatingAnExportUsesTheExistingFileEvenAtTheLimit() {
    val target = directory.root.resolve("report.pdf")
    val store = OwnedAssetStore(directory.root, 3L) { it.endsWith(".pdf") }

    store.write(target) { it.write(ByteArray(3)) }
    store.write(target) { error("the existing export must be returned") }

    assertEquals(listOf(target.name), directory.root.list()!!.toList())
  }

  @Test fun reconciliationKeepsReferencedAndPendingPhotosAcrossStoreInstances() {
    val linked = directory.newFile("photo_1111111111111111.jpg").apply { writeByte(1) }
    val orphan = directory.newFile("photo_2222222222222222.jpg").apply { writeByte(2) }
    val pending = directory.root.resolve("photo_3333333333333333.jpg")
    val unrelated = directory.newFile("other.jpg")
    val partial = directory.root.resolve(".asset.pending")
    val store = OwnedAssetStore(directory.root, 10L, DeviceRules::validPhotoName)
    val recreated = OwnedAssetStore(directory.root, 10L, DeviceRules::validPhotoName)

    store.write(pending, awaitingAttachment = true) { it.write(3) }
    partial.writeByte(9)
    recreated.retainOnly(setOf(linked.name))
    recreated.finishAttachment(pending.name, attached = false)

    assertTrue(linked.isFile)
    assertTrue(pending.isFile)
    assertTrue(unrelated.isFile)
    assertFalse(orphan.exists())
    assertFalse(partial.exists())

    store.finishAttachment(pending.name, attached = true)
    recreated.retainOnly(setOf(linked.name, pending.name))
    assertTrue(pending.isFile)
    recreated.updateReferences(emptySet(), setOf(pending.name))
    assertFalse(pending.exists())
  }

  @Test fun removalDuringAttachmentIsReclaimedWhenTheCaptureFinishes() {
    val pending = directory.root.resolve("photo_1111111111111111.jpg")
    val store = OwnedAssetStore(directory.root, 10L, DeviceRules::validPhotoName)
    store.write(pending, awaitingAttachment = true) { it.write(1) }
    store.beginAttachment(pending.name)

    store.updateReferences(emptySet(), setOf(pending.name))
    assertTrue(pending.isFile)
    store.finishAttachment(pending.name, attached = true)

    assertFalse(pending.exists())
  }

  @Test fun aRenewedDurableReferenceCancelsDeletionWhileAttachmentSettles() {
    val pending = directory.root.resolve("photo_1111111111111111.jpg")
    val store = OwnedAssetStore(directory.root, 10L, DeviceRules::validPhotoName)
    store.write(pending, awaitingAttachment = true) { it.write(1) }
    store.beginAttachment(pending.name)

    store.updateReferences(emptySet(), setOf(pending.name))
    store.updateReferences(setOf(pending.name), emptySet())
    store.finishAttachment(pending.name, attached = true)

    assertTrue(pending.isFile)
  }

  @Test fun replacementCanCleanUpACaptureWhoseSaveNeverBegan() {
    val abandoned = directory.root.resolve("photo_1111111111111111.jpg")
    val original = OwnedAssetStore(directory.root, 10L, DeviceRules::validPhotoName)
    val replacement = OwnedAssetStore(directory.root, 10L, DeviceRules::validPhotoName)
    original.write(abandoned, awaitingAttachment = true) { it.write(1) }

    original.closeAttachments()
    assertThrows(IllegalStateException::class.java) { original.beginAttachment(abandoned.name) }
    replacement.retainOnly(emptySet())

    assertFalse(abandoned.exists())
  }

  @Test fun replacementKeepsAnUnsettledSaveUntilItSeesADurableReference() {
    val uncertain = directory.root.resolve("photo_1111111111111111.jpg")
    val original = OwnedAssetStore(directory.root, 10L, DeviceRules::validPhotoName)
    val replacement = OwnedAssetStore(directory.root, 10L, DeviceRules::validPhotoName)
    original.write(uncertain, awaitingAttachment = true) { it.write(1) }
    original.beginAttachment(uncertain.name)

    original.closeAttachments()
    replacement.retainOnly(emptySet())
    assertTrue(uncertain.isFile)

    replacement.retainOnly(setOf(uncertain.name))
    assertTrue(uncertain.isFile)
    replacement.updateReferences(emptySet(), setOf(uncertain.name))
    assertFalse(uncertain.exists())
  }

  @Test fun abandoningACaptureReclaimsQuota() {
    val pending = directory.root.resolve("photo_1111111111111111.jpg")
    val next = directory.root.resolve("photo_2222222222222222.jpg")
    val store = OwnedAssetStore(directory.root, 1L, DeviceRules::validPhotoName)

    store.write(pending, awaitingAttachment = true) { it.write(1) }
    assertThrows(AssetStorageFull::class.java) { store.write(next) { it.write(2) } }
    store.finishAttachment(pending.name, attached = false)
    store.write(next) { it.write(2) }

    assertFalse(pending.exists())
    assertEquals(1L, next.length())
  }

  @Test fun cleanupRejectsInvalidNamesAndSkipsSymbolicLinks() {
    val retained = directory.newFile("photo_1111111111111111.jpg")
    val alias = directory.root.resolve("photo_2222222222222222.jpg")
    Files.createSymbolicLink(alias.toPath(), retained.toPath())
    val store = OwnedAssetStore(directory.root, 10L, DeviceRules::validPhotoName)

    assertThrows(IllegalArgumentException::class.java) {
      store.retainOnly(setOf("../invalid.jpg"))
    }
    assertThrows(IllegalArgumentException::class.java) {
      store.updateReferences(emptySet(), setOf(retained.name, "../invalid.jpg"))
    }
    store.retainOnly(setOf(retained.name))
    assertTrue(retained.isFile)
    assertTrue(Files.isSymbolicLink(alias.toPath()))
  }

  private fun java.io.File.writeByte(value: Int) = writeBytes(byteArrayOf(value.toByte()))
}

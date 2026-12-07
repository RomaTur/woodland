package com.romatur.woodland.review

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.OutputStream

internal class AssetStorageFull : IOException()

/** The temporary file lives beside the final asset so publishing it is atomic. */
internal class OwnedAssetStore(
  private val directory: File,
  private val limit: Long,
  private val isAssetName: (String) -> Boolean,
) {
  private enum class AttachmentState { CAPTURED, SAVING, LINKED, REMOVED }
  private data class Attachment(
    var owner: OwnedAssetStore?,
    var state: AttachmentState = AttachmentState.CAPTURED,
  )

  private var attachmentsClosed = false

  fun write(
    target: File,
    awaitingAttachment: Boolean = false,
    writeContent: (OutputStream) -> Unit,
  ) = synchronized(writeLock) {
    require(target.parentFile == directory && isAssetName(target.name))
    check(!awaitingAttachment || !attachmentsClosed)
    if (target.isFile && target.length() > 0L) {
      if (awaitingAttachment) throw IOException("Cannot replace a captured asset")
      return@synchronized
    }
    val attachment = if (awaitingAttachment) File(directory.canonicalFile, target.name) else null

    val files = directory.listFiles() ?: throw IOException("Cannot list asset directory")
    var remaining = limit - files.filter { it.isFile && isAssetName(it.name) }.sumOf { it.length() }
    if (remaining <= 0L) throw AssetStorageFull()

    // Reuse a single staging path after a process interruption.
    val staged = File(directory, STAGED_NAME)
    try {
      FileOutputStream(staged).use { raw ->
        val bounded = object : OutputStream() {
          override fun write(value: Int) {
            if (remaining < 1L) throw AssetStorageFull()
            raw.write(value)
            remaining--
          }

          override fun write(bytes: ByteArray, offset: Int, count: Int) {
            if (count > remaining) throw AssetStorageFull()
            raw.write(bytes, offset, count)
            remaining -= count
          }
        }
        writeContent(bounded)
        raw.fd.sync()
      }
      if (staged.length() == 0L || !staged.renameTo(target)) {
        throw IOException("Cannot publish asset")
      }
      if (attachment != null) pendingAttachments[attachment] = Attachment(this)
    } finally {
      staged.delete()
    }
  }

  fun beginAttachment(name: String) = synchronized(writeLock) {
    require(isAssetName(name))
    val attachment = pendingAttachments[File(directory.canonicalFile, name)]
    check(attachment != null && attachment.owner === this)
    if (attachment.state == AttachmentState.CAPTURED) attachment.state = AttachmentState.SAVING
  }

  fun finishAttachment(name: String, attached: Boolean) = synchronized(writeLock) {
    require(isAssetName(name))
    val file = File(directory.canonicalFile, name)
    val attachment = pendingAttachments[file]
    if (attachment?.owner !== this) return@synchronized
    pendingAttachments.remove(file)
    if (attachment.state == AttachmentState.REMOVED || (!attached && attachment.state != AttachmentState.LINKED)) {
      deleteOwnedFile(file)
    }
  }

  fun closeAttachments() = synchronized(writeLock) {
    attachmentsClosed = true
    val entries = pendingAttachments.entries.iterator()
    while (entries.hasNext()) {
      val attachment = entries.next().value
      if (attachment.owner !== this) continue
      // An AsyncStorage write already in flight can outlive its original bridge.
      if (attachment.state == AttachmentState.SAVING) attachment.owner = null
      else entries.remove()
    }
  }

  fun retainOnly(retained: Set<String>) = synchronized(writeLock) {
    require(retained.all(isAssetName))
    val canonicalDirectory = directory.canonicalFile
    val files = canonicalDirectory.listFiles() ?: throw IOException("Cannot list asset directory")
    for (file in files) {
      if (file.name in retained) {
        confirmReference(file)
      } else if (file !in pendingAttachments && (file.name == STAGED_NAME || isAssetName(file.name))) {
        deleteOwnedFile(file)
      }
    }
  }

  fun updateReferences(added: Set<String>, removed: Set<String>) = synchronized(writeLock) {
    require(added.all(isAssetName) && removed.all(isAssetName))
    val canonicalDirectory = directory.canonicalFile
    for (name in added) confirmReference(File(canonicalDirectory, name))
    for (name in removed) {
      val file = File(canonicalDirectory, name)
      val attachment = pendingAttachments[file]
      if (attachment?.owner != null) {
        attachment.state = AttachmentState.REMOVED
      } else {
        pendingAttachments.remove(file)
        deleteOwnedFile(file)
      }
    }
  }

  private fun confirmReference(file: File) {
    val attachment = pendingAttachments[file] ?: return
    if (attachment.owner == null) pendingAttachments.remove(file)
    else attachment.state = AttachmentState.LINKED
  }

  private fun deleteOwnedFile(file: File) {
    if (!file.isFile || file != file.canonicalFile) return
    if (!file.delete() && file.exists()) throw IOException("Cannot remove asset")
  }

  private companion object {
    const val STAGED_NAME = ".asset.pending"
    val writeLock = Any()
    // A recreated bridge can share disk with imports that an older bridge has published.
    val pendingAttachments = mutableMapOf<File, Attachment>()
  }
}

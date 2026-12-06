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
  fun write(
    target: File,
    awaitingAttachment: Boolean = false,
    writeContent: (OutputStream) -> Unit,
  ) = synchronized(writeLock) {
    require(target.parentFile == directory && isAssetName(target.name))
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
      if (attachment != null) pendingAttachments.add(attachment)
    } finally {
      staged.delete()
    }
  }

  fun finishAttachment(name: String, attached: Boolean) = synchronized(writeLock) {
    require(isAssetName(name))
    val file = File(directory.canonicalFile, name)
    if (pendingAttachments.remove(file) && !attached) deleteOwnedFile(file)
  }

  fun retainOnly(retained: Set<String>) = synchronized(writeLock) {
    require(retained.all(isAssetName))
    val canonicalDirectory = directory.canonicalFile
    val files = canonicalDirectory.listFiles() ?: throw IOException("Cannot list asset directory")
    for (file in files) {
      if (file.name == STAGED_NAME || (isAssetName(file.name) && file.name !in retained)) {
        deleteOwnedFile(file)
      }
    }
  }

  fun delete(names: Set<String>) = synchronized(writeLock) {
    require(names.all(isAssetName))
    val canonicalDirectory = directory.canonicalFile
    for (name in names) deleteOwnedFile(File(canonicalDirectory, name))
  }

  private fun deleteOwnedFile(file: File) {
    if (file in pendingAttachments || !file.isFile || file != file.canonicalFile) return
    if (!file.delete() && file.exists()) throw IOException("Cannot remove asset")
  }

  private companion object {
    const val STAGED_NAME = ".asset.pending"
    val writeLock = Any()
    // A recreated bridge can share disk with imports that an older bridge has published.
    val pendingAttachments = mutableSetOf<File>()
  }
}

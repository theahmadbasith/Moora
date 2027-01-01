package com.moora.pos

import androidx.core.content.FileProvider

/** Kelas sendiri agar tidak bentrok dengan FileProvider milik plugin Tauri. */
class MooraFileProvider : FileProvider()

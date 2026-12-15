import { db } from '../../db';
import { captureSyncSession, assertSyncSession, requireSyncArray } from '../../utils/syncState';

export const radioRepository = {

  /* ========================================================================
     SECTION 1: PLAYLISTS MANAGEMENT
     ======================================================================== */

  async getLocalPlaylists() {
    if (!db.playlists) return [];
    return await db.playlists.orderBy('created_at').reverse().toArray();
  },

  async getLocalPlaylist(localId) {
    return await db.playlists.get(localId);
  },

  async getLocalPlaylistByServerId(serverId) {
    if (!serverId) return null;
    return await db.playlists.where('id').equals(serverId).first();
  },

  async addLocalPlaylist(playlistData) {
    return await db.playlists.add(playlistData);
  },

  async updateLocalPlaylist(localId, updates) {
    return await db.playlists.update(localId, updates);
  },

  async update_playlist_server_id(local_temp_id, server_real_id) {
    return await this.updateLocalPlaylist(local_temp_id, { id: server_real_id });
  },

  async deleteLocalPlaylist(localId) {
    return await db.transaction('rw', db.playlists, db.tracks, async () => {
      await db.tracks.where('playlist_local_id').equals(localId).delete();
      await db.playlists.delete(localId);
    });
  },

  /* ========================================================================
     SECTION 2: TRACKS MANAGEMENT
     ======================================================================== */

  async getLocalTracks(playlistLocalId) {
    if (!db.tracks || playlistLocalId == null) return [];
    let tracks = await db.tracks.where('playlist_local_id').equals(playlistLocalId).toArray();
    if (tracks && tracks.length > 0) return tracks;

    const num = Number(playlistLocalId);
    if (!Number.isNaN(num) && num !== playlistLocalId) {
      tracks = await db.tracks.where('playlist_local_id').equals(num).toArray();
      if (tracks && tracks.length > 0) return tracks;
    }

    const str = String(playlistLocalId);
    if (str !== playlistLocalId) {
      tracks = await db.tracks.where('playlist_local_id').equals(str).toArray();
      if (tracks && tracks.length > 0) return tracks;
    }

    tracks = await db.tracks.filter(t => t.playlist_local_id == playlistLocalId || (t.playlist_id != null && t.playlist_id == playlistLocalId)).toArray();
    return tracks || [];
  },

  async getLocalTrack(id) { return await db.tracks.get(id); },

  async getLocalTrackByYoutubeId(youtube_id) {
    return db.tracks.where('youtube_id').equals(youtube_id).first();
  },

  async getLocalTrackByServerId(serverId) {
    if (!serverId) return null;
    return await db.tracks.where('id').equals(serverId).first();
  },

  async addLocalTrack(data) {
    const lyricsStatus = await this._checkRealLyricsStatus(data.youtube_id);

    const payload = {
      ...data,
      has_lyrics: lyricsStatus.has_lyrics,
      lyrics_unavailable: lyricsStatus.lyrics_unavailable
    };
    return await db.tracks.add(payload);
  },

  async updateTrackLyricsStatus(localId, status) {
    return await db.tracks.update(localId, status);
  },

  async updateLocalTrack(id, updates) { return await db.tracks.update(id, updates); },

  async deleteLocalTrack(id) { return await db.tracks.delete(id); },

  /* ========================================================================
     SECTION 3: GLOBAL CACHE (AUDIO E VIDEO)
     ======================================================================== */

  async saveTrackAudio(trackLocalId, youtubeId, audioBlob) {
    if (!audioBlob) {
      throw new Error("Tentativa de salvar blob nulo ou indefinido.");
    }

    if (audioBlob.size < 50000) {
      throw new Error(`Blob suspeito detectado (Tamanho: ${audioBlob.size} bytes). Abortando persistência.`);
    }

    if (audioBlob.type && !audioBlob.type.startsWith('audio/')) {
      console.warn(`[RadioRepo] Aviso: Tipo MIME incomum (${audioBlob.type}), mas prosseguindo com validação de tamanho.`);
    }

    return await db.transaction('rw', db.tracks, db.global_audio_cache, async () => {
      await db.global_audio_cache.put({
        youtube_id: youtubeId,
        audio_blob: audioBlob,
        created_at: new Date().toISOString()
      });

      await db.tracks.update(trackLocalId, {
        is_offline: true,
        audio_blob: null
      });
    });
  },

  async getGlobalAudioBlob(youtubeId) {
    if (!youtubeId) return null;
    const record = await db.global_audio_cache.get(youtubeId);
    return record ? record.audio_blob : null;
  },

  async saveTrackVideo(trackLocalId, youtubeId, videoBlob) {
    if (!videoBlob) {
      throw new Error("Tentativa de salvar blob de vídeo nulo ou indefinido.");
    }

    if (videoBlob.size < 50000) {
      throw new Error(`Blob de vídeo suspeito detectado (${videoBlob.size} bytes). Abortando persistência.`);
    }

    return await db.transaction('rw', db.tracks, db.global_video_cache, async () => {
      await db.global_video_cache.put({
        youtube_id: youtubeId,
        video_blob: videoBlob,
        created_at: new Date().toISOString(),
      });

      await db.tracks.update(trackLocalId, {
        is_offline: true,
        is_video_offline: true,
      });
    });
  },

  async getGlobalVideoBlob(youtubeId) {
    if (!youtubeId) return null;
    const record = await db.global_video_cache.get(youtubeId);
    return record ? record.video_blob : null;
  },

  async getPendingMediaDownloads() {
    if (!db.media_downloads) return [];
    return await db.media_downloads.where('status').equals('downloading').sortBy('started_at');
  },

  async getMediaDownload(key) {
    if (!db.media_downloads || !key) return null;
    return await db.media_downloads.get(key);
  },

  async upsertMediaDownload(record) {
    if (!db.media_downloads || !record?.key) return null;
    return await db.media_downloads.put(record);
  },

  async appendMediaDownloadChunk(key, seq, blob, offset, metaPatch = {}) {
    if (!db.media_downloads || !db.media_download_chunks) return;
    await db.transaction('rw', db.media_downloads, db.media_download_chunks, async () => {
      await db.media_download_chunks.put({
        key,
        seq,
        data: blob,
        size: blob.size,
        offset,
      });
      await db.media_downloads.update(key, {
        ...metaPatch,
        updated_at: new Date().toISOString(),
      });
    });
  },

  async resetMediaDownloadChunks(key, metaPatch = {}) {
    if (!db.media_downloads || !db.media_download_chunks) return;
    await db.transaction('rw', db.media_downloads, db.media_download_chunks, async () => {
      await db.media_download_chunks.where('key').equals(key).delete();
      await db.media_downloads.update(key, {
        bytes_received: 0,
        chunk_count: 0,
        progress: 0,
        ...metaPatch,
        updated_at: new Date().toISOString(),
      });
    });
  },

  async assembleMediaDownloadBlob(key, fallbackType = 'audio/mpeg') {
    if (!db.media_download_chunks) return null;
    const chunks = await db.media_download_chunks.where('key').equals(key).sortBy('seq');
    if (!chunks.length) return null;
    return new Blob(chunks.map((chunk) => chunk.data), { type: fallbackType });
  },

  async clearMediaDownload(key) {
    if (!db.media_downloads || !db.media_download_chunks || !key) return;
    await db.transaction('rw', db.media_downloads, db.media_download_chunks, async () => {
      await db.media_downloads.delete(key);
      await db.media_download_chunks.where('key').equals(key).delete();
    });
  },

  async getTrackBlob(trackLocalId) {
    const track = await db.tracks.get(trackLocalId);

    if (!track) return null;

    if (track.audio_blob) {
      return track.audio_blob;
    }

    if (track.youtube_id) {
      const audioBlob = await this.getGlobalAudioBlob(track.youtube_id);
      if (audioBlob) return audioBlob;
      return await this.getGlobalVideoBlob(track.youtube_id);
    }

    return null;
  },

  /**
   * Verifica se uma música já possui o áudio baixado (Local ou Global)
   */
  async hasAudioBlob(localId) {
    const track = await db.tracks.get(localId);
    if (!track) return false;

    if (track.is_offline && track.youtube_id) {
      return await this.hasGlobalPlayableMedia(track.youtube_id);
    }

    return !!track.audio_blob;
  },

  /**
   * Verifica existência no cache global de forma performática
   */
  async hasGlobalAudio(youtube_id) {
    if (!youtube_id) return false;
    const count = await db.global_audio_cache.where('youtube_id').equals(youtube_id).count();
    return count > 0;
  },

  async hasGlobalVideo(youtube_id) {
    if (!youtube_id) return false;
    const count = await db.global_video_cache.where('youtube_id').equals(youtube_id).count();
    return count > 0;
  },

  async hasGlobalPlayableMedia(youtube_id) {
    const [hasAudio, hasVideo] = await Promise.all([
      this.hasGlobalAudio(youtube_id),
      this.hasGlobalVideo(youtube_id),
    ]);
    return hasAudio || hasVideo;
  },

  async filterExistingAudioIds(youtubeIds) {
    if (!youtubeIds || youtubeIds.length === 0) return [];
    const uniqueIds = [...new Set(youtubeIds)];
    const results = await db.global_audio_cache.bulkGet(uniqueIds);
    return results
      .filter(item => item !== undefined && item !== null)
      .map(item => item.youtube_id);
  },

  async filterExistingVideoIds(youtubeIds) {
    if (!youtubeIds || youtubeIds.length === 0) return [];
    const uniqueIds = [...new Set(youtubeIds)];
    const results = await db.global_video_cache.bulkGet(uniqueIds);
    return results
      .filter(item => item !== undefined && item !== null)
      .map(item => item.youtube_id);
  },

  async getAllDownloadedVideoIds() {
    try {
      const files = await db.global_audio_cache.toArray();
      return files.map(f => f.youtube_id);
    } catch {
      return [];
    }
  },

  async getAllDownloadedVideoMediaIds() {
    try {
      const files = await db.global_video_cache.toArray();
      return files.map(f => f.youtube_id);
    } catch {
      return [];
    }
  },

  async _checkRealLyricsStatus(youtube_id) {
    if (!youtube_id) return { has_lyrics: false, lyrics_unavailable: false };

    const entry = await db.lyrics.get(youtube_id);

    if (entry) {
      if (entry.content && Array.isArray(entry.content) && entry.content.length > 0) {
        return { has_lyrics: true, lyrics_unavailable: false };
      }

      return { has_lyrics: false, lyrics_unavailable: true };
    }

    return { has_lyrics: false, lyrics_unavailable: false };
  },

  /* ========================================================================
     SECTION 4: SYNC HELPERS (SMART MERGE IMPLEMENTADO)
     ======================================================================== */
  async mergeApiPlaylists(apiData, { isDelta = false } = {}) {
    const isCurrent = captureSyncSession();
    if (!db.playlists) return;

    const playlistsFromServer = requireSyncArray(apiData);
    for (const playlist of playlistsFromServer) {
      if (playlist.tracks !== undefined) requireSyncArray(playlist.tracks);
    }

    console.log(`[RadioRepo] Processando Sync de ${playlistsFromServer.length} playlists.`);

    return db.transaction('rw', db.playlists, db.tracks, db.lyrics, db.global_audio_cache, db.global_video_cache, async () => {
      assertSyncSession(isCurrent);

      const serverIdsSet = new Set(playlistsFromServer.map(p => p.id));
      const allLocalPlaylists = await db.playlists.toArray();

      // 1. Limpeza de Playlists Obsoletas
      for (const localPl of allLocalPlaylists) {
        if (!isDelta && localPl.id && !serverIdsSet.has(localPl.id)) {
          console.log(`[RadioRepo] Excluindo playlist obsoleta localmente: ${localPl.name}`);
          await db.tracks.where('playlist_local_id').equals(localPl.local_id).delete();
          await db.playlists.delete(localPl.local_id);
        }
      }

      // 2. Insert/Update Playlists e Tracks
      for (const apiPl of playlistsFromServer) {
        if (!apiPl.id) continue;

        let localPl = await db.playlists.where('id').equals(apiPl.id).first();

        const plPayload = {
          name: apiPl.name,
          cover: apiPl.cover,
          id: apiPl.id,
          user_id: apiPl.user_id,
          collection_id: apiPl.collection_id !== undefined ? apiPl.collection_id : (localPl?.collection_id ?? null),
          creator_id: apiPl.creator_id !== undefined ? apiPl.creator_id : (localPl?.creator_id ?? null),
          channel_id: apiPl.channel_id !== undefined ? apiPl.channel_id : (localPl?.channel_id ?? null),
          created_at: apiPl.created_at,
          updated_at: apiPl.updated_at
        };

        let playlistLocalId;

        if (localPl) {
          plPayload.local_id = localPl.local_id;
          await db.playlists.put(plPayload);
          playlistLocalId = localPl.local_id;
        } else {
          playlistLocalId = await db.playlists.add(plPayload);
        }

        if (apiPl.tracks && Array.isArray(apiPl.tracks)) {
          const serverTrackIds = new Set(apiPl.tracks.map(t => t.id));
          const localTracks = await db.tracks.where('playlist_local_id').equals(playlistLocalId).toArray();

          // Remove tracks que sumiram do servidor
          for (const localTrack of localTracks) {
            if (localTrack.id && !serverTrackIds.has(localTrack.id)) {
              await db.tracks.delete(localTrack.local_id);
            }
          }

          // Insere/Atualiza tracks
          for (const apiTrack of apiPl.tracks) {
            const existingTrack = await db.tracks.where('id').equals(apiTrack.id).first();

            const lyricsStatus = await this._checkRealLyricsStatus(apiTrack.youtube_id);
            const hasAudio = await this.hasGlobalAudio(apiTrack.youtube_id);
            const hasVideo = await this.hasGlobalVideo(apiTrack.youtube_id);
            const isOffline = hasAudio || hasVideo || (existingTrack && (!!existingTrack.audio_blob || !!existingTrack.is_offline));

            const trackPayload = {
              id: apiTrack.id,
              playlist_id: apiPl.id,
              playlist_local_id: playlistLocalId,
              youtube_id: apiTrack.youtube_id,
              title: apiTrack.title,
              channel: apiTrack.channel,
              channel_id: apiTrack.channel_id !== undefined ? apiTrack.channel_id : (existingTrack?.channel_id ?? null),
              creator_id: apiTrack.creator_id !== undefined ? apiTrack.creator_id : (existingTrack?.creator_id ?? null),
              collection_id: apiTrack.collection_id !== undefined ? apiTrack.collection_id : (existingTrack?.collection_id ?? null),
              thumbnail: apiTrack.thumbnail,
              duration_seconds: apiTrack.duration_seconds,
              created_at: apiTrack.created_at,
              source: apiTrack.source || 'youtube',
              storage_key: apiTrack.storage_key || null,
              original_size_bytes: apiTrack.original_size_bytes || null,
              has_lyrics: lyricsStatus.has_lyrics,
              lyrics_unavailable: lyricsStatus.lyrics_unavailable,
              is_offline: !!isOffline,
              is_video_offline: hasVideo || !!existingTrack?.is_video_offline,
            };

            if (existingTrack) {
              trackPayload.local_id = existingTrack.local_id;

              if (existingTrack.audio_blob) {
                trackPayload.audio_blob = existingTrack.audio_blob;
              }

              await db.tracks.put(trackPayload);
            } else {
              await db.tracks.add(trackPayload);
            }
          }
        }
      }
      assertSyncSession(isCurrent);
    });
  },

  async clearLocalData() {
    const tables = [db.playlists, db.tracks];
    if (db.media_downloads) tables.push(db.media_downloads);
    if (db.media_download_chunks) tables.push(db.media_download_chunks);
    await db.transaction('rw', tables, async () => {
      await db.tracks.clear();
      await db.playlists.clear();
      if (db.media_downloads) await db.media_downloads.clear();
      if (db.media_download_chunks) await db.media_download_chunks.clear();
    });
  }
};

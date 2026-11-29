export function slugifyCreatorId(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatDuration(seconds) {
  const total = Math.floor(Number(seconds) || 0);
  if (!Number.isFinite(total) || total <= 0) return "";
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function formatRemainingMinutes(positionSeconds, durationSeconds) {
  const duration = Number(durationSeconds) || 0;
  const position = Number(positionSeconds) || 0;
  if (duration <= 0) return "";
  const remaining = Math.max(0, Math.ceil((duration - position) / 60));
  return remaining > 0 ? `${remaining} min restantes` : "Quase concluído";
}

export function formatRelativeDate(value) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  const diffDays = Math.floor((Date.now() - parsed.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays === 0) return "Hoje";
  if (diffDays === 1) return "Ontem";
  if (diffDays > 1 && diffDays < 7) return `Há ${diffDays} dias`;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: diffDays > 300 ? "numeric" : undefined,
  }).format(parsed);
}

export function normalizeTextKey(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function canPlayTrack(track) {
  if (!track) return false;
  return Boolean(
    track.youtube_id
      || (track.source === "upload" && track.storage_key)
      || track.local_id
      || (track.title && String(track.title).trim().length > 0),
  );
}

export function canStartRadio(track) {
  if (!track) return false;
  if (String(track.youtube_id || "").startsWith("upload:")) return false;
  return Boolean(track.youtube_id || (track.title && String(track.title).trim().length > 0));
}

export function canOpenShow(show) {
  if (!show) return false;
  return Boolean(
    show.show_id
      || show.id
      || show.feed_url
      || show.channel_id
      || show.url_or_id
      || show.itunes_id
      || show.source_key,
  );
}

export function isTrackCurrentlyPlaying(player, track) {
  if (!player || player.active_context !== "music" || !player.current_music || !track) return false;
  const cur = player.current_music;
  if (track.local_id && cur.local_id) return String(track.local_id) === String(cur.local_id);
  if (track.youtube_id && cur.youtube_id) return String(track.youtube_id) === String(cur.youtube_id);
  if (track.id && cur.id) return String(track.id) === String(cur.id);
  return false;
}

export function normalizeDiscoveredEpisode(episode) {
  if (!episode) return null;
  const fallbackId = episode.id
    || (episode.external_id ? `discover:${episode.external_id}` : null)
    || episode.guid
    || episode.audio_url
    || null;
  return {
    ...episode,
    id: fallbackId,
    kind: "episode",
  };
}

export function isEpisodeCurrentlyPlaying(player, episode) {
  if (!player || player.active_context !== "podcast" || !player.current_episode || !episode) return false;
  const cur = player.current_episode;
  const epId = episode.id || (episode.external_id ? `discover:${episode.external_id}` : null);
  if (epId && cur.id && String(epId) === String(cur.id)) return true;
  if (episode.external_id && cur.external_id && String(episode.external_id) === String(cur.external_id)) return true;
  if (episode.audio_url && cur.audio_url && episode.audio_url === cur.audio_url) return true;
  return false;
}

export function findSubscribedShow(podcastsStore, item) {
  if (!podcastsStore?.subscriptions?.length || !item) return null;
  const itemIds = [item.show_id, item.id].filter((v) => v != null).map(String);
  const itemKeys = [
    item.source_key,
    item.feed_url,
    item.channel_id,
    item.url_or_id,
  ].filter(Boolean).map((v) => String(v).trim().toLowerCase());
  const itemTitle = normalizeTextKey(item.title);
  const itemAuthor = normalizeTextKey(item.author);

  return podcastsStore.subscriptions.find((sub) => {
    const subShowId = sub.show_id != null ? String(sub.show_id) : null;
    const subId = sub.id != null ? String(sub.id) : null;
    if (subShowId && itemIds.includes(subShowId)) return true;
    if (subId && itemIds.includes(subId)) return true;

    const subKeys = [sub.source_key, sub.show?.source_key, sub.feed_url, sub.website_url]
      .filter(Boolean)
      .map((v) => String(v).trim().toLowerCase());
    if (itemKeys.some((key) => subKeys.includes(key))) return true;

    if (itemTitle && normalizeTextKey(sub.title) === itemTitle) {
      if (!itemAuthor || !sub.author || normalizeTextKey(sub.author) === itemAuthor) return true;
    }
    return false;
  }) || null;
}

export function resolveSubscribePayload(item) {
  if (!item) return null;
  const isYoutube = item.source_type === "youtube_channel"
    || item.source_type === "youtube"
    || Boolean(item.channel_id);
  if (isYoutube) {
    const target = item.channel_id || item.source_key || item.url_or_id || item.external_id;
    return target ? { source_type: "youtube_channel", url_or_id: String(target).trim() } : null;
  }
  const feedUrl = item.feed_url || (typeof item.url_or_id === "string" && /^https?:\/\//i.test(item.url_or_id) ? item.url_or_id : null)
    || (typeof item.source_key === "string" && /^https?:\/\//i.test(item.source_key) ? item.source_key : null);
  if (feedUrl) return { source_type: "rss", url_or_id: feedUrl.trim() };
  if (item.itunes_id) return { source_type: "rss", itunes_id: String(item.itunes_id).trim(), url_or_id: String(item.itunes_id).trim() };
  return null;
}

export function getPodcastKey(item) {
  if (!item) return "";
  return String(
    item.show_id
      || item.id
      || item.feed_url
      || item.channel_id
      || item.itunes_id
      || item.url_or_id
      || `${item.title || ""}:${item.author || ""}`,
  );
}

export function toCreatorPayloadFromTrack(track, defaultSourceType = "music_artist") {
  if (!track) return null;
  const name = String(track.channel || track.artist || track.author || "").trim();
  const rawId = track.channel_id ? String(track.channel_id).trim() : "";
  const source_type = track.source_type
    || (rawId.startsWith("UC") ? "youtube_channel" : defaultSourceType);
  const external_id = rawId || slugifyCreatorId(name);
  if (!external_id || !name) return null;
  return {
    source_type,
    external_id,
    name,
    avatar_url: track.thumbnail || track.artwork_url || null,
  };
}

export function toCreatorPayloadFromShow(show) {
  if (!show) return null;
  const name = String(show.author || show.title || "").trim();
  if (!name) return null;
  const isYoutube = show.source_type === "youtube_channel" || show.source_type === "youtube" || Boolean(show.channel_id);
  const external_id = isYoutube
    ? String(show.channel_id || show.source_key || show.external_id || slugifyCreatorId(name))
    : String(show.itunes_id || show.feed_url || slugifyCreatorId(name));
  return {
    source_type: isYoutube ? "youtube_channel" : "rss_author",
    external_id,
    name,
    avatar_url: show.artwork_url || show.thumbnail_url || null,
  };
}

export function findFollowedCreatorRecord(podcastsStore, creator) {
  if (!podcastsStore?.followed_creators?.length || !creator) return null;
  return podcastsStore.followed_creators.find(
    (entry) => entry.source_type === creator.source_type
      && String(entry.external_id) === String(creator.external_id),
  ) || null;
}

export function creatorSourceLabel(sourceType) {
  if (sourceType === "youtube_channel") return "YouTube";
  if (sourceType === "rss_author") return "Podcaster";
  return "Artista";
}

export function getCreatorInitial(name) {
  const clean = String(name || "").trim();
  return clean ? clean.charAt(0).toUpperCase() : "?";
}

export function toSafeHttpUrl(url) {
  const raw = String(url || "").trim();
  return /^https?:\/\//i.test(raw) ? raw : null;
}

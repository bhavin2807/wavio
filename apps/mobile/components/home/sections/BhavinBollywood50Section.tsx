import { memo, useMemo, useState } from "react";
import { useSectionEnabled } from "@/components/home/enabledSections";
import HomeSection from "@/components/home/sections/HomeSection";
import SongCard from "@/components/home/sections/SongCard";
import { SONG_CAROUSEL_SKELETON } from "@/components/home/sections/skeletons";
import { usePlaylist } from "@/hooks/backend/usePlaylists";
import { useWithoutUnrecommended } from "@/hooks/useHiddenTracks";
import { useYourPlaylists } from "@/hooks/useYourPlaylists";
import {
  bollywood50Title,
  pickBollywood50Playlist,
  sliceBollywood50,
} from "@/services/bhavinBollywood50";
import type { Child, Playlist } from "@/services/openSubsonic/types";

interface Bollywood50RowProps {
  playlist: Playlist;
  sectionIndex: number;
}

function Bollywood50Row({ playlist, sectionIndex }: Bollywood50RowProps) {
  const enabled = useSectionEnabled(sectionIndex);
  const { data, isLoading, error } = usePlaylist(playlist.id);
  const entries = useMemo(
    () => sliceBollywood50(data?.playlist?.entry),
    [data],
  );
  const songs = useWithoutUnrecommended<Child>(entries);
  const list = songs ?? [];
  return (
    <HomeSection
      title={bollywood50Title(list.length)}
      subtitle="Spotify · weekly chart"
      seeAllHref={`/playlists/${playlist.id}`}
      isLoading={!enabled || isLoading}
      error={error}
      isEmpty={!list.length}
      skeleton={SONG_CAROUSEL_SKELETON}
    >
      {list.map((song, index) => (
        <SongCard key={song.id} track={song} trackList={list} index={index} />
      ))}
    </HomeSection>
  );
}

interface BhavinBollywood50SectionProps {
  sectionIndex: number;
  shuffleSeed?: number;
}

/**
 * "Latest Bollywood 50" row pinned at the top of the music home.
 *
 * The server's weekly pipeline (weekly_charts_pipeline.py) fills a Bollywood
 * Top 50 playlist from the Spotify Hot Hits Hindi chart. This picks the best
 * matching playlist from the user's list and shows its first 50 tracks; it
 * hides itself cleanly when no such playlist exists yet.
 */
function BhavinBollywood50Section({
  sectionIndex,
  shuffleSeed,
}: BhavinBollywood50SectionProps) {
  const enabled = useSectionEnabled(sectionIndex);
  const [mountSeed] = useState(() => Date.now());
  const seed = shuffleSeed ?? mountSeed;
  const { all, isLoading, error } = useYourPlaylists(seed, enabled);
  const playlist = useMemo(() => pickBollywood50Playlist(all), [all]);

  if (!playlist) {
    return (
      <HomeSection
        title="Latest Bollywood 50"
        isLoading={!enabled || isLoading}
        error={error}
        isEmpty
        skeleton={SONG_CAROUSEL_SKELETON}
      >
        {null}
      </HomeSection>
    );
  }
  return <Bollywood50Row playlist={playlist} sectionIndex={sectionIndex} />;
}

export default memo(BhavinBollywood50Section);

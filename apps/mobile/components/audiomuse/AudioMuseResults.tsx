import { LegendList } from "@legendapp/list/react-native";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import EmptyDisplay from "@/components/EmptyDisplay";
import ErrorDisplay from "@/components/ErrorDisplay";
import GeneratedTrackListActions from "@/components/tracks/GeneratedTrackListActions";
import TrackListItem from "@/components/tracks/TrackListItem";
import TrackListItemSkeleton from "@/components/tracks/TrackListItemSkeleton";
import { Box } from "@/components/ui/box";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { useHydratedTracks } from "@/hooks/audioMuse/useHydratedTracks";
import { useWithoutUnrecommended } from "@/hooks/useHiddenTracks";
import { useScreenBottomPadding } from "@/hooks/useScreenBottomPadding";
import useSearchMusicFolderIds from "@/hooks/useSearchMusicFolderIds";
import { useTrackListPress } from "@/hooks/useTrackListPress";
import type { Child } from "@/services/openSubsonic/types";
import useAudioMuse, {
  type AudioMuseIndexScope,
  selectEmptyReason,
} from "@/stores/audioMuse";
import { useCurrentMusicFolderIds } from "@/stores/musicFolders";
import type { QueueSource } from "@/stores/queue";
import { loadingData } from "@/utils/loadingData";

// Every AudioMuse generator and search ends here: a ranked list of item ids
// becomes a playable, saveable track list. Hydration lives in the hook so the
// backend — not this component — decides how ids resolve.
export default function AudioMuseResults({
  itemIds,
  directTracks,
  aiNote,
  source,
  emptyMessage,
  canSave = true,
  defaultPlaylistName,
  indexScope = "analysis",
  header,
  isSearch = false,
}: {
  /** A search the listener typed: scoped like the Search tab, nothing left out as not recommended. */
  isSearch?: boolean;
  /** Scrolls with the list, above the count and actions. */
  header?: ReactNode;
  itemIds: string[];
  /** Pre-resolved Hi-Res tracks from DeepSeek-V3.2 / Bhavin AI fallback when AudioMuse index is empty or unavailable. */
  directTracks?: Child[] | null;
  /** Optional subtitle note shown above song count (e.g. model name). */
  aiNote?: string;
  source: QueueSource;
  emptyMessage?: string;
  canSave?: boolean;
  /** Pre-fills the save dialog when the generator implies a name. */
  defaultPlaylistName?: string;
  /** Which AudioMuse index produced these ids, so an empty list can be explained. */
  indexScope?: AudioMuseIndexScope;
}) {
  const { t } = useTranslation();
  const screenBottomPadding = useScreenBottomPadding();

  const selectedFolderIds = useCurrentMusicFolderIds();
  const searchFolderIds = useSearchMusicFolderIds();
  const hasDirect = Boolean(directTracks && directTracks.length > 0);
  const {
    data,
    isLoading: hydrating,
    error: hydrateError,
  } = useHydratedTracks(hasDirect ? [] : itemIds, {
    musicFolderIds: isSearch ? searchFolderIds : selectedFolderIds,
  });
  const isLoading = hasDirect ? false : hydrating;
  const error = hasDirect ? null : hydrateError;
  const recommendable = useWithoutUnrecommended(data?.tracks);
  const tracks = hasDirect
    ? (directTracks ?? [])
    : isSearch
      ? data?.tracks
      : recommendable;
  const outsideSelectionCount = hasDirect ? 0 : (data?.outsideSelection ?? 0);
  const handleTrackPress = useTrackListPress(tracks, source);
  const analyzedTrackCount = useAudioMuse((store) => store.analyzedTrackCount);
  const clapIndexedCount = useAudioMuse((store) => store.clapIndexedCount);

  // The generator answers with ids the library may no longer have; saying so
  // beats silently returning a shorter playlist than the count promised.
  const missingCount = hasDirect
    ? 0
    : data
      ? itemIds.length - data.tracks.length - outsideSelectionCount
      : 0;

  // An empty result set usually means the query matched nothing — but on a
  // deployment that never finished (or never ran) an analysis it means the index
  // is empty, and no rephrasing will ever help. Say which it is.
  const emptyReason = selectEmptyReason(
    { analyzedTrackCount, clapIndexedCount },
    indexScope,
  );
  const resolvedEmptyMessage =
    emptyReason === "notAnalyzed"
      ? t("app.audiomuse.notScanned.library")
      : emptyReason === "clapNotIndexed"
        ? t("app.audiomuse.notScanned.clap")
        : emptyMessage;

  return (
    <LegendList
      recycleItems
      data={isLoading ? loadingData(8) : (tracks ?? [])}
      renderItem={({ item, index }) =>
        isLoading ? (
          <TrackListItemSkeleton index={index} className="px-6" />
        ) : (
          <TrackListItem
            track={item}
            index={index}
            onPress={handleTrackPress}
            showCoverArt
            className="px-6"
          />
        )
      }
      ListHeaderComponent={
        <VStack className="pb-2 gap-y-3">
          {header}
          <VStack className="gap-y-1 px-6">
            {aiNote ? (
              <Text
                className="text-emerald-400 text-xs font-semibold"
                numberOfLines={2}
              >
                ✨ {aiNote}
              </Text>
            ) : null}
            <Text className="text-primary-100" numberOfLines={1}>
              {t("app.shared.songCount", { count: tracks?.length ?? 0 })}
            </Text>
            {missingCount > 0 && (
              <Text className="text-primary-100 text-sm">
                {t("app.audiomuse.results.missing", {
                  count: missingCount,
                })}
              </Text>
            )}
            {outsideSelectionCount > 0 && (
              <Text className="text-primary-100 text-sm">
                {t("app.audiomuse.results.outsideSelection", {
                  count: outsideSelectionCount,
                })}
              </Text>
            )}
          </VStack>
          <GeneratedTrackListActions
            tracks={tracks ?? []}
            source={source}
            canSave={canSave}
            defaultPlaylistName={defaultPlaylistName}
            queuedMessage={(count) =>
              t("app.audiomuse.results.queued", { count })
            }
          />
          {error && (
            <Box className="px-6">
              <ErrorDisplay error={error} />
            </Box>
          )}
        </VStack>
      }
      ListEmptyComponent={
        isLoading ? null : resolvedEmptyMessage ? (
          <Text className="text-primary-100 text-center px-6 my-4">
            {resolvedEmptyMessage}
          </Text>
        ) : (
          <EmptyDisplay />
        )
      }
      contentContainerStyle={{ paddingBottom: screenBottomPadding }}
      showsVerticalScrollIndicator={false}
    />
  );
}

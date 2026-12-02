import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Disc3,
  Headphones,
  Heart,
  Home,
  Library,
  LayoutGrid,
  ListMusic,
  Maximize2,
  MessageCircle,
  Mic2,
  Music2,
  MoreHorizontal,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Radio,
  Search,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Tv2,
  UsersRound,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ImageWithFallback } from "@/app/components/figma/ImageWithFallback";
import { ArtistPublicProfile, PublicProfileBySlug } from "@/app/components/artist-public-profile";
import { AccountMenu } from "@/app/components/account-menu";
import { UserProfile } from "@/app/components/user-profile";
import { NotificationInbox } from "@/app/components/notification-inbox";
import { DiscoverPage } from "@/app/components/discover-page";
import { DirectMessagesPanel } from "@/app/components/direct-messages-panel";
import { startThemeTransition } from "@/lib/theme-transition";
import {
  fetchAlbums,
  fetchArtistDirectory,
  fetchCatalogTracks,
  fetchMyFollowing,
  fetchMyPlaylists,
  fetchPublicUserById,
  createPlaylist,
  fetchStudioReleases,
  getCurrentUser,
  fetchTrackEngagement,
  likeTrack,
  unlikeTrack,
  recordTrackPlay,
  type AuthUser,
  type CatalogTrack,
  type ArtistDirectoryItem,
  type StudioAlbum,
  type StudioRelease,
  type UserPlaylist,
} from "@/lib/auth-api";

type MediaItem = {
  title: string;
  creator: string;
  type: "Music" | "Movie" | "Series" | "Podcast" | "Audiobook" | "Live";
  image: string;
  meta: string;
  status?: string;
  trackId?: number;
  artistId?: number;
};

type PlaybackSnapshot = {
  item: MediaItem;
  currentTime: number;
};

const PLAYBACK_STORAGE_KEY = "music-room-playback";
const NAVIGATION_STORAGE_KEY = "music-room-navigation";

type NavigationSnapshot = {
  activeFilter: string;
  view: "home" | "profile" | "notifications" | "library" | "discover";
  profileInitialSection: "profile" | "creator";
  audioSettingsOpen: boolean;
  dark: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMediaType(value: unknown): value is MediaItem["type"] {
  return (
    value === "Music" ||
    value === "Movie" ||
    value === "Series" ||
    value === "Podcast" ||
    value === "Audiobook" ||
    value === "Live"
  );
}

function readPlaybackSnapshot(): PlaybackSnapshot | null {
  const raw = localStorage.getItem(PLAYBACK_STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.item)) {
      localStorage.removeItem(PLAYBACK_STORAGE_KEY);
      return null;
    }

    const { item, currentTime } = parsed;
    if (
      typeof item.trackId !== "number" ||
      !Number.isInteger(item.trackId) ||
      item.trackId <= 0 ||
      typeof item.title !== "string" ||
      typeof item.creator !== "string" ||
      !isMediaType(item.type) ||
      typeof item.image !== "string" ||
      typeof item.meta !== "string" ||
      typeof currentTime !== "number" ||
      !Number.isFinite(currentTime) ||
      currentTime < 0
    ) {
      localStorage.removeItem(PLAYBACK_STORAGE_KEY);
      return null;
    }

    const restoredItem: MediaItem = {
      trackId: item.trackId,
      title: item.title,
      creator: item.creator,
      type: item.type,
      image: item.image,
      meta: item.meta,
      ...(typeof item.status === "string" ? { status: item.status } : {}),
    };
    return { item: restoredItem, currentTime };
  } catch {
    localStorage.removeItem(PLAYBACK_STORAGE_KEY);
    return null;
  }
}

function savePlaybackSnapshot(item: MediaItem, currentTime: number): void {
  if (!item.trackId) return;
  localStorage.setItem(
    PLAYBACK_STORAGE_KEY,
    JSON.stringify({ item, currentTime }),
  );
}

function clearPlaybackSnapshot(): void {
  localStorage.removeItem(PLAYBACK_STORAGE_KEY);
}

function createWaveformBars(trackId: number): number[] {
  let seed = trackId || 1;
  let amplitude = 0.25;

  return Array.from({ length: 240 }, () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    amplitude = amplitude * 0.62 + (seed / 0x100000000) * 0.38;
    return 2 + Math.round(amplitude * 22);
  });
}

const items: MediaItem[] = [
  {
    title: "Open Frequencies",
    creator: "Mira Sol",
    type: "Music",
    image: "https://images.unsplash.com/photo-1511379938547-c1f69419868d?auto=format&fit=crop&w=900&q=85",
    meta: "3m 42s",
  },
  {
    title: "Afterglow",
    creator: "The Slow Signals",
    type: "Music",
    image: "https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=900&q=85",
    meta: "4m 08s",
  },
  {
    title: "After Midnight",
    creator: "Mira Sol Pictures",
    type: "Movie",
    image: "https://images.unsplash.com/photo-1611339641187-9da7660e05cd?auto=format&fit=crop&w=900&q=85",
    meta: "1h 48m",
  },
  {
    title: "Signals",
    creator: "A Field Note Original",
    type: "Podcast",
    image: "https://images.unsplash.com/photo-1593697909683-bccb1b9e68a4?auto=format&fit=crop&w=900&q=85",
    meta: "E12 · 42m",
  },
  {
    title: "Northbound",
    creator: "Ava Tanaka",
    type: "Audiobook",
    image: "https://images.unsplash.com/photo-1541963463532-d68292c34b19?auto=format&fit=crop&w=900&q=85",
    meta: "8h 16m",
  },
  {
    title: "Open Air / Live",
    creator: "Transmission 04",
    type: "Live",
    image: "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=900&q=85",
    meta: "12.8k watching",
  },
  {
    title: "The Quiet City",
    creator: "Season two",
    type: "Series",
    image: "https://images.unsplash.com/photo-1637867164881-808e8bdc63b8?auto=format&fit=crop&w=900&q=85",
    meta: "S2 E04",
  },
  {
    title: "Second Nature",
    creator: "Arc Studio",
    type: "Movie",
    image: "https://images.unsplash.com/photo-1629278357549-b413116d211c?auto=format&fit=crop&w=900&q=85",
    meta: "2h 04m",
  },
  {
    title: "The Long Form",
    creator: "Noah Ellis",
    type: "Podcast",
    image: "https://images.unsplash.com/photo-1531651008558-ed1740375b39?auto=format&fit=crop&w=900&q=85",
    meta: "E38 · 56m",
  },
  {
    title: "Neon Archive",
    creator: "Season one",
    type: "Series",
    image: "https://images.unsplash.com/photo-1571684130085-5d27aa7a687b?auto=format&fit=crop&w=900&q=85",
    meta: "S1 E07",
  },
  {
    title: "Under the Same Sky",
    creator: "Lina March",
    type: "Audiobook",
    image: "https://images.unsplash.com/photo-1615714901553-bfb2b5a27750?auto=format&fit=crop&w=900&q=85",
    meta: "5h 24m",
  },
  {
    title: "Field Theory",
    creator: "A film by Evan Cole",
    type: "Movie",
    image: "https://images.unsplash.com/photo-1560800589-3d88290dd749?auto=format&fit=crop&w=900&q=85",
    meta: "1h 36m",
  },
  {
    title: "The Last Window",
    creator: "Iris North Films",
    type: "Movie",
    image: "https://images.unsplash.com/photo-1704731267961-d540db5890f7?auto=format&fit=crop&w=900&q=85",
    meta: "1h 52m",
  },
  {
    title: "Nocturne",
    creator: "A film by Mara Chen",
    type: "Movie",
    image: "https://images.unsplash.com/photo-1597088246857-4f05c6d8a9eb?auto=format&fit=crop&w=900&q=85",
    meta: "2h 11m",
  },
  {
    title: "Public Record",
    creator: "Season three",
    type: "Series",
    image: "https://images.unsplash.com/photo-1761431290212-e1b476b966f3?auto=format&fit=crop&w=900&q=85",
    meta: "S3 E02",
  },
  {
    title: "The Crossing",
    creator: "Limited series",
    type: "Series",
    image: "https://images.unsplash.com/photo-1560800589-3d88290dd749?auto=format&fit=crop&w=900&q=85",
    meta: "S1 E05",
  },
  {
    title: "Working Theory",
    creator: "Elena Ross",
    type: "Podcast",
    image: "https://images.unsplash.com/photo-1660631228116-b3643559f611?auto=format&fit=crop&w=900&q=85",
    meta: "E19 · 48m",
  },
  {
    title: "Room Tone",
    creator: "Studio Journal",
    type: "Podcast",
    image: "https://images.unsplash.com/photo-1642437317106-5716114cfede?auto=format&fit=crop&w=900&q=85",
    meta: "E07 · 31m",
  },
  {
    title: "A Brief History of Time",
    creator: "Read by Simon Prebble",
    type: "Audiobook",
    image: "https://images.unsplash.com/photo-1495175448924-1d9a30c90a42?auto=format&fit=crop&w=900&q=85",
    meta: "5h 46m",
  },
  {
    title: "The Hours Between",
    creator: "Nadia Wells",
    type: "Audiobook",
    image: "https://images.unsplash.com/photo-1615714891303-5c99c8f0f11d?auto=format&fit=crop&w=900&q=85",
    meta: "9h 08m",
  },
  {
    title: "Main Stage",
    creator: "Live from Barcelona",
    type: "Live",
    image: "https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3?auto=format&fit=crop&w=900&q=85",
    meta: "8.4k watching",
  },
  {
    title: "Night Session",
    creator: "Live from London",
    type: "Live",
    image: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=900&q=85",
    meta: "Starts in 24m",
  },
];

const filterOptions = [
  { label: "All", section: "ALL", icon: LayoutGrid },
  { label: "Music", section: "MUSIC", icon: Music2 },
  { label: "Movies", section: "VIDEO", icon: Clapperboard },
  { label: "Series", section: "VIDEO", icon: Tv2 },
  { label: "Stream", section: "STREAM", icon: Radio },
  { label: "Podcasts", section: "PODCAST", icon: Mic2 },
  { label: "Audiobooks", section: "AUDIOBOOK", icon: BookOpen },
];

const filters = filterOptions.map(({ label }) => label);

function readNavigationSnapshot(): NavigationSnapshot | null {
  const raw = localStorage.getItem(NAVIGATION_STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const validViews = ["home", "profile", "notifications", "library", "discover"];
    if (
      typeof parsed.activeFilter !== "string" ||
      !filters.includes(parsed.activeFilter) ||
      typeof parsed.view !== "string" ||
      !validViews.includes(parsed.view) ||
      (parsed.profileInitialSection !== "profile" && parsed.profileInitialSection !== "creator") ||
      typeof parsed.audioSettingsOpen !== "boolean" ||
      typeof parsed.dark !== "boolean"
    ) {
      localStorage.removeItem(NAVIGATION_STORAGE_KEY);
      return null;
    }
    return parsed as NavigationSnapshot;
  } catch {
    localStorage.removeItem(NAVIGATION_STORAGE_KEY);
    return null;
  }
}

function matchesFilter(item: MediaItem, filter: string) {
  return (
    filter === "All" ||
    (filter === "Stream" && item.type === "Live") ||
    item.type === filter ||
    `${item.type}s` === filter
  );
}

function IconButton({
  label,
  children,
  onClick,
  active = false,
}: {
  label: string;
  children: React.ReactNode;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  active?: boolean;
}) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid size-10 shrink-0 place-items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
        active
          ? "bg-foreground text-background hover:text-red-500"
          : "text-muted-foreground hover:bg-secondary hover:text-red-500"
      }`}
    >
      {children}
    </button>
  );
}

function MediaApp() {
  const [restoredNavigation] = useState(readNavigationSnapshot);
  const [dark, setDark] = useState(restoredNavigation?.dark ?? true);
  const [activeFilter, setActiveFilter] = useState(restoredNavigation?.activeFilter ?? "All");
  const [query, setQuery] = useState("");
  const [catalogTracks, setCatalogTracks] = useState<CatalogTrack[]>([]);
  const [artistDirectory, setArtistDirectory] = useState<ArtistDirectoryItem[]>([]);
  const [selectedCreatorSlug, setSelectedCreatorSlug] = useState<string | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [searchArtists, setSearchArtists] = useState<ArtistDirectoryItem[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [restoredPlayback] = useState<PlaybackSnapshot | null>(() =>
    readPlaybackSnapshot(),
  );
  const [selected, setSelected] = useState<MediaItem>(
    () => restoredPlayback?.item ?? items[0],
  );
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [audioSettingsOpen, setAudioSettingsOpen] = useState(restoredNavigation?.audioSettingsOpen ?? false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(
    () => restoredPlayback?.currentTime ?? 0,
  );
  const [audioDuration, setAudioDuration] = useState(0);
  const [liked, setLiked] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(restoredNavigation?.view === "profile");
  const [notificationsOpen, setNotificationsOpen] = useState(restoredNavigation?.view === "notifications");
  const [libraryOpen, setLibraryOpen] = useState(restoredNavigation?.view === "library");
  const [discoverOpen, setDiscoverOpen] = useState(restoredNavigation?.view === "discover");
  const [directMessagesOpen, setDirectMessagesOpen] = useState(false);
  const [profileInitialSection, setProfileInitialSection] = useState<"profile" | "creator">(
    restoredNavigation?.profileInitialSection ?? "profile",
  );
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isVideoSelected = selected.type === "Movie" || selected.type === "Series";
  const activeMediaRef = isVideoSelected ? videoRef : audioRef;
  const pendingResumeRef = useRef<number | null>(
    restoredPlayback?.currentTime ?? null,
  );

  useEffect(() => {
    const view: NavigationSnapshot["view"] = profileOpen
      ? "profile"
      : notificationsOpen
        ? "notifications"
        : libraryOpen
          ? "library"
          : discoverOpen
            ? "discover"
            : "home";
    localStorage.setItem(
      NAVIGATION_STORAGE_KEY,
      JSON.stringify({ activeFilter, view, profileInitialSection, audioSettingsOpen, dark } satisfies NavigationSnapshot),
    );
  }, [activeFilter, audioSettingsOpen, dark, discoverOpen, libraryOpen, notificationsOpen, profileInitialSection, profileOpen]);
  const waveformBars = useMemo(
    () => createWaveformBars(selected.trackId ?? 1),
    [selected.trackId],
  );

  useEffect(() => {
    let active = true;
    fetchCatalogTracks()
      .then((tracks) => {
        if (!active) return;
        setCatalogTracks(tracks);
        setCatalogError(null);
        const restoredTrack = restoredPlayback?.item.trackId
          ? tracks.find((track) => track.id === restoredPlayback.item.trackId)
          : undefined;
        if (restoredTrack) {
          setSelected(catalogTrackToMediaItem(restoredTrack));
        } else if (!restoredPlayback && tracks.length > 0) {
          setSelected(catalogTrackToMediaItem(tracks[0]));
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setCatalogError(
            error instanceof Error ? error.message : "No se pudo conectar con el catálogo.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [restoredPlayback]);

  useEffect(() => {
    let active = true;
    fetchArtistDirectory()
      .then((artists) => { if (active) setArtistDirectory(artists); })
      .catch(() => { if (active) setArtistDirectory([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const searchTerm = query.trim();
    if (!searchTerm) {
      setSearchArtists([]);
      setSearchError(null);
      setSearchLoading(false);
      setSearchOpen(false);
      return;
    }

    let active = true;
    const timerId = window.setTimeout(() => {
      setSearchLoading(true);
      void fetchArtistDirectory(searchTerm)
        .then((artists) => {
          if (active) {
            setSearchArtists(artists);
            setSearchError(null);
            setSearchOpen(true);
          }
        })
        .catch((error: unknown) => {
          if (active) {
            setSearchArtists([]);
            setSearchError(
              error instanceof Error ? error.message : "No se pudieron buscar perfiles.",
            );
            setSearchOpen(true);
          }
        })
        .finally(() => {
          if (active) setSearchLoading(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timerId);
    };
  }, [query]);

  useEffect(() => {
    const saveBeforePageExit = () => {
      const media = activeMediaRef.current;
      if (selected.trackId && media) {
        savePlaybackSnapshot(selected, media.currentTime);
      }
    };
    window.addEventListener("pagehide", saveBeforePageExit);
    return () => window.removeEventListener("pagehide", saveBeforePageExit);
  }, [selected, activeMediaRef]);

  useEffect(() => {
    let active = true;
    if (!selected.trackId) {
      setLiked(false);
      return () => { active = false; };
    }
    fetchTrackEngagement(selected.trackId)
      .then((result) => { if (active) setLiked(result.viewer_liked); })
      .catch(() => { if (active) setLiked(false); });
    return () => { active = false; };
  }, [selected.trackId]);

  const toggleSelectedLike = async () => {
    if (!selected.trackId || likeBusy) return;
    setLikeBusy(true);
    try {
      if (liked) await unlikeTrack(selected.trackId);
      else await likeTrack(selected.trackId);
      setLiked(!liked);
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Inicia sesión para indicar que te gusta.");
    } finally {
      setLikeBusy(false);
    }
  };
  const audioSource = selected.trackId ? `/api/tracks/${selected.trackId}/stream` : null;

  useEffect(() => {
    const media = activeMediaRef.current;
    if (!media) return;

    const inactiveMedia = isVideoSelected ? audioRef.current : videoRef.current;
    if (inactiveMedia) {
      inactiveMedia.pause();
      inactiveMedia.removeAttribute("src");
      inactiveMedia.load();
    }

    media.volume = volume;
    media.muted = muted;
    media.playbackRate = playbackRate;

    if (!audioSource) {
      media.pause();
      media.removeAttribute("src");
      media.load();
      setCurrentTime(0);
      setAudioDuration(0);
      return;
    }

    if (media.getAttribute("src") !== audioSource) {
      media.src = audioSource;
      media.load();
    }
  }, [activeMediaRef, audioSource, isVideoSelected, muted, playbackRate, volume]);

  const catalogItems = useMemo(
    () => catalogTracks.map(catalogTrackToMediaItem),
    [catalogTracks],
  );
  const selectedArtist = artistDirectory.find((artist) =>
    selected.artistId
      ? artist.id === selected.artistId
      : artist.display_name.trim().toLocaleLowerCase() === selected.creator.trim().toLocaleLowerCase(),
  );
  useEffect(() => {
    if (!selected.artistId) {
      setSelectedCreatorSlug(null);
      return;
    }
    const directoryArtist = artistDirectory.find((artist) => artist.id === selected.artistId);
    if (directoryArtist) {
      setSelectedCreatorSlug(directoryArtist.slug);
      return;
    }

    let active = true;
    setSelectedCreatorSlug(null);
    void fetchPublicUserById(selected.artistId)
      .then((creator) => {
        if (active) setSelectedCreatorSlug(creator.public_slug ?? creator.artist_slug);
      })
      .catch(() => {
        if (active) setSelectedCreatorSlug(null);
      });
    return () => { active = false; };
  }, [artistDirectory, selected.artistId]);

  const selectedArtistHref = selectedArtist
    ? `/artists/${selectedArtist.slug}`
    : selectedCreatorSlug
      ? `/artists/${selectedCreatorSlug}`
      : null;
  const availableItems = catalogItems.length > 0 ? catalogItems : items;
  const visibleItems = useMemo(() => {
    return availableItems.filter((item) => {
      const filterMatch = matchesFilter(item, activeFilter);
      const searchMatch = `${item.title} ${item.creator} ${item.type}`
        .toLowerCase()
        .includes(query.toLowerCase());
      return filterMatch && searchMatch;
    });
  }, [activeFilter, availableItems, query]);
  const matchingTracks = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();
    if (!searchTerm) return [];
    return catalogTracks
      .filter((track) =>
        `${track.title} ${track.artist} ${track.media_kind}`.toLowerCase().includes(searchTerm),
      )
      .slice(0, 6);
  }, [catalogTracks, query]);

  const shelves = [
    { title: "Music", eyebrow: "01 / Albums & singles", type: "Music" as const },
    { title: "Movies", eyebrow: "02 / Feature films", type: "Movie" as const },
    { title: "Series", eyebrow: "03 / Episodic stories", type: "Series" as const },
    { title: "Live now", eyebrow: "04 / Happening now", type: "Live" as const },
    { title: "Podcasts", eyebrow: "05 / Listen & learn", type: "Podcast" as const },
    { title: "Audiobooks", eyebrow: "06 / Long-form listening", type: "Audiobook" as const },
  ].filter(
    (shelf) =>
      activeFilter === "All" ||
      (activeFilter === "Stream" && shelf.type === "Live") ||
      activeFilter === shelf.type ||
      activeFilter === `${shelf.type}s`,
  );

  const categoryCards = [
    { label: "Music", note: "Albums & singles", icon: Music2 },
    { label: "Movies", note: "Films & documentaries", icon: Clapperboard },
    { label: "Series", note: "Shows & originals", icon: Tv2 },
    { label: "Stream", note: "Live events & broadcasts", icon: Radio },
    { label: "Podcasts", note: "Talks & stories", icon: Mic2 },
    { label: "Audiobooks", note: "Books, read aloud", icon: Headphones },
  ];

  const categoryDescriptions: Record<string, string> = {
    Music: "Albums and singles, all in one place.",
    Movies: "Feature films and documentaries, ready to explore.",
    Series: "Follow episodic stories and continue where you left off.",
    Stream: "Live broadcasts and events, separate from on-demand video.",
    Podcasts: "Conversations, interviews, and stories to listen to.",
    Audiobooks: "Long-form listening for your next chapter.",
  };
  const activeFilterOption =
    filterOptions.find(({ label }) => label === activeFilter) ?? filterOptions[0];
  const ActiveFilterIcon = activeFilterOption.icon;

  const selectFilter = (filter: string) => {
    setLibraryOpen(false);
    setDiscoverOpen(false);
    setActiveFilter(filter);
    if (filter === "All" || matchesFilter(selected, filter)) return;

    const nextSelected = availableItems.find((item) => matchesFilter(item, filter));
    if (nextSelected) {
      pendingResumeRef.current = null;
      clearPlaybackSnapshot();
      setSelected(nextSelected);
      setDetailsOpen(true);
      setPlaying(false);
      setLiked(false);
    }
  };

  const moveFilter = (direction: -1 | 1) => {
    const currentIndex = filters.indexOf(activeFilter);
    const nextIndex = (currentIndex + direction + filters.length) % filters.length;
    selectFilter(filters[nextIndex]);
  };

  const chooseItem = (item: MediaItem) => {
    pendingResumeRef.current = null;
    setLibraryOpen(false);
    setDiscoverOpen(false);
    setSelected(item);
    setDetailsOpen(true);
    setCurrentTime(0);
    setAudioDuration(0);
    setLiked(false);
    setAudioError(null);

    if (!item.trackId) {
      clearPlaybackSnapshot();
      setPlaying(true);
      return;
    }
    savePlaybackSnapshot(item, 0);

    const media = item.type === "Movie" || item.type === "Series" ? videoRef.current : audioRef.current;
    audioRef.current?.pause();
    videoRef.current?.pause();
    if (!media) {
      setAudioError("El reproductor multimedia no está disponible.");
      setPlaying(false);
      return;
    }

    media.src = `/api/tracks/${item.trackId}/stream`;
    media.volume = volume;
    media.muted = muted;
    media.playbackRate = playbackRate;
    media.load();
    void media.play().then(
      () => {
        setPlaying(true);
        setAudioError(null);
      },
      () => {
        setPlaying(false);
        setAudioError("No se pudo reproducir este archivo multimedia.");
      },
    );
  };

  const togglePlayback = () => {
    if (!audioSource) {
      setPlaying((current) => !current);
      return;
    }

    const media = activeMediaRef.current;
    if (!media) {
      setAudioError("El reproductor multimedia no está disponible.");
      return;
    }

    if (!media.paused) {
      media.pause();
      setPlaying(false);
      savePlaybackSnapshot(selected, media.currentTime);
      return;
    }

    void media.play().then(
      () => {
        setPlaying(true);
        setAudioError(null);
      },
      () => {
        setPlaying(false);
        setAudioError("No se pudo reproducir este archivo multimedia.");
      },
    );
  };
  const openProfile = (section: "profile" | "creator") => {
    setNotificationsOpen(false);
    setLibraryOpen(false);
    setDiscoverOpen(false);
    setProfileInitialSection(section);
    setProfileOpen(true);
  };

  const toggleTheme = () => startThemeTransition(() => setDark((current) => !current));

  const openDiscover = () => {
    setProfileOpen(false);
    setNotificationsOpen(false);
    setLibraryOpen(false);
    setDiscoverOpen(true);
  };

  return (
    <div className={dark ? "dark" : ""}>
      <div className="h-dvh min-h-[640px] overflow-hidden bg-background font-[Manrope] text-foreground selection:bg-foreground selection:text-background">
        <header className="fixed inset-x-0 top-0 z-30 flex h-[72px] items-center gap-3 border-b border-border bg-background px-3 md:px-5">
          <div className="flex w-[220px] shrink-0 items-center gap-3 lg:w-[252px]">
            <div className="grid size-10 place-items-center rounded-full border-2 border-red-500 text-red-500">
              <ActiveFilterIcon size={19} strokeWidth={2} />
            </div>
            <span className="min-w-0 truncate text-sm font-semibold tracking-tight">
              42 BASE <span className="text-muted-foreground">/ {activeFilterOption.section}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <IconButton label="Previous content filter" onClick={() => moveFilter(-1)}>
              <ChevronLeft size={18} />
            </IconButton>
            <IconButton label="Next content filter" onClick={() => moveFilter(1)}>
              <ChevronRight size={18} />
            </IconButton>
          </div>

          <div className="relative mx-auto w-full max-w-[620px]">
            <label className="flex h-11 items-center rounded-full border border-border bg-card px-4 transition focus-within:border-foreground">
              <Search size={18} className="shrink-0 text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => {
                  if (query.trim()) setSearchOpen(true);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setSearchOpen(false);
                }}
                placeholder="Buscar canciones, artistas o perfiles"
                aria-label="Buscar canciones, artistas o perfiles"
                className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground"
              />
              <kbd className="hidden rounded border border-border px-2 py-0.5 font-[DM_Mono] text-[10px] text-muted-foreground sm:block">⌘ K</kbd>
            </label>
            {searchOpen && query.trim() && (
              <section
                aria-label="Resultados de búsqueda"
                className="absolute inset-x-0 top-[calc(100%+8px)] z-50 max-h-[min(70vh,460px)] overflow-y-auto rounded-xl border border-border bg-background p-3 shadow-2xl"
              >
                {searchError && (
                  <p role="alert" className="mb-3 rounded-lg bg-red-500/10 p-3 text-xs text-red-500">
                    {searchError}
                  </p>
                )}
                {searchLoading && (
                  <p className="px-2 py-2 text-xs text-muted-foreground">Buscando perfiles…</p>
                )}
                {searchArtists.length > 0 && (
                  <div className="mb-3">
                    <p className="mb-2 px-2 font-[DM_Mono] text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
                      Perfiles de artistas
                    </p>
                    <div className="space-y-1">
                      {searchArtists.slice(0, 5).map((artist) => (
                        <a
                          key={artist.id}
                          href={`/artists/${artist.slug}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-secondary"
                        >
                          <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-xs font-semibold">
                            {artist.images[0]?.url ? (
                              <img src={artist.images[0].url} alt="" className="size-full object-cover" />
                            ) : (
                              artist.display_name.slice(0, 1).toUpperCase()
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold">{artist.display_name}</span>
                            <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                              {artist.creator_type} · {artist.followers_total} seguidores
                            </span>
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                {matchingTracks.length > 0 && (
                  <div>
                    <p className="mb-2 px-2 font-[DM_Mono] text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
                      Canciones y contenido
                    </p>
                    <div className="space-y-1">
                      {matchingTracks.map((track) => (
                        <button
                          type="button"
                          key={track.id}
                          onClick={() => {
                            setSearchOpen(false);
                            chooseItem(catalogTrackToMediaItem(track));
                          }}
                          className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-secondary"
                        >
                          <ImageWithFallback
                            src={track.images[0]?.url ?? ""}
                            alt=""
                            className="size-9 shrink-0 rounded-md object-cover"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold">{track.title}</span>
                            <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                              {track.artist} · {track.media_kind}
                            </span>
                          </span>
                          <Play size={14} className="shrink-0 text-muted-foreground" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {!searchLoading && !searchError && searchArtists.length === 0 && matchingTracks.length === 0 && (
                  <p className="px-2 py-3 text-xs text-muted-foreground">
                    No se encontraron canciones ni perfiles para «{query.trim()}».
                  </p>
                )}
              </section>
            )}
          </div>

          <div className="flex w-auto shrink-0 items-center justify-end gap-1 lg:w-[276px]">
            <AccountMenu
              onOpenProfile={() => {
                openProfile("profile");
              }}
              onOpenNotifications={() => {
                setProfileOpen(false);
                setLibraryOpen(false);
                setDiscoverOpen(false);
                setNotificationsOpen(true);
              }}
            />
          </div>
        </header>

        <aside className="fixed bottom-[86px] left-0 top-[72px] z-20 hidden w-[76px] flex-col items-center border-r border-border bg-background py-4 md:flex">
          <nav
            className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none]"
            aria-label="Primary"
          >
            <IconButton label="Home" active={activeFilter === "All" && !libraryOpen} onClick={() => selectFilter("All")}><Home size={20} /></IconButton>
            {categoryCards.filter(({ label }) => label !== "More").map(({ label, icon: CategoryIcon }) => {
              const selectedCategory =
                activeFilter === label ||
                (label === "Movies" && activeFilter === "Movie") ||
                (label === "Podcasts" && activeFilter === "Podcast") ||
                (label === "Audiobooks" && activeFilter === "Audiobook");

              return (
                <IconButton
                  key={label}
                  label={label}
                  active={selectedCategory}
                  onClick={() => selectFilter(label)}
                >
                  <CategoryIcon size={19} strokeWidth={1.7} />
                </IconButton>
              );
            })}
            <IconButton
              label="Library"
              active={libraryOpen}
              onClick={() => {
                setProfileOpen(false);
                setNotificationsOpen(false);
                setDiscoverOpen(false);
                setLibraryOpen(true);
              }}
            >
              <Library size={20} />
            </IconButton>
          </nav>
          <div className="my-3 h-px w-8 shrink-0 bg-border" />
          <IconButton
            label="Audio settings"
            active={audioSettingsOpen}
            onClick={() => setAudioSettingsOpen(true)}
          >
            <SlidersHorizontal size={20} />
          </IconButton>
          <IconButton label="Add content" onClick={() => openProfile("creator")}>
            <Plus size={20} />
          </IconButton>
        </aside>

        <div className="fixed bottom-[104px] right-4 z-50 flex flex-col gap-2 sm:right-6">
          <button
            type="button"
            aria-label="Abrir asistente Discover"
            aria-pressed={discoverOpen}
            onClick={openDiscover}
            className={`inline-flex h-11 items-center gap-2 rounded-full border px-4 text-xs font-semibold shadow-lg transition ${discoverOpen ? "border-foreground bg-foreground text-background" : "border-border bg-background text-foreground hover:bg-secondary"}`}
          >
            <Sparkles size={16} /> IA / Discover
          </button>
          <button
            type="button"
            aria-label="Abrir mensajes"
            aria-pressed={directMessagesOpen}
            onClick={() => setDirectMessagesOpen(true)}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-background px-4 text-xs font-semibold text-foreground shadow-lg transition hover:bg-secondary"
          >
            <MessageCircle size={16} /> Mensajes
          </button>
        </div>

        <main
          className={`absolute bottom-[86px] left-0 right-0 top-[72px] overflow-y-auto md:left-[76px] ${
            detailsOpen ? "xl:right-[304px]" : ""
          }`}
        >
          <div className="mx-auto max-w-[1500px] px-4 pb-14 pt-5 md:px-7">
            {catalogError && (
              <p role="alert" className="mb-5 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-500">
                Error al conectar con el catálogo: {catalogError}
              </p>
            )}
            {profileOpen ? (
              <UserProfile
                initialSection={profileInitialSection}
                onClose={() => setProfileOpen(false)}
                darkMode={dark}
                onToggleTheme={toggleTheme}
              />
            ) : notificationsOpen ? (
              <NotificationInbox onClose={() => setNotificationsOpen(false)} />
            ) : libraryOpen ? (
              <LibraryPage examples={items} onChoose={chooseItem} />
            ) : discoverOpen ? (
              <DiscoverPage onChoose={(track) => chooseItem(catalogTrackToMediaItem(track))} />
            ) : (
              <>
            <div className="mb-7 flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              {filters.map((filter) => (
                <button
                  key={filter}
                  onClick={() => selectFilter(filter)}
                  className={`whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition ${
                    activeFilter === filter
                      ? "border-transparent bg-foreground text-background"
                      : "border-border bg-transparent text-muted-foreground hover:border-foreground hover:text-foreground"
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>

            {activeFilter === "All" ? (
              <>
            <section className="mb-10 grid min-h-[310px] overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[1.4fr_0.6fr]">
              <div className="group relative min-h-[330px] overflow-hidden bg-muted">
                <ImageWithFallback
                  src={selected.image}
                  alt={`${selected.title} featured artwork`}
                  className="absolute inset-0 size-full object-cover grayscale transition duration-500 group-hover:grayscale-0"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 text-white md:p-8">
                  <p className="mb-3 font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-white/70">
                    Featured / {selected.type}
                  </p>
                  <h1 className="max-w-lg text-4xl font-semibold leading-[0.95] tracking-[-0.055em] md:text-6xl">{selected.title}</h1>
                  <p className="mt-4 text-sm text-white/70">
                    {selectedArtistHref ? <a href={selectedArtistHref} className="underline-offset-4 hover:text-white hover:underline">{selected.creator}</a> : selected.creator} · {selected.meta}
                  </p>
                  <div className="mt-6 flex items-center gap-3">
                    <button
                      onClick={togglePlayback}
                      className="flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-black transition hover:bg-white/80"
                    >
                      {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
                      {selected.type === "Live" ? "Watch live" : playing ? "Pause" : "Play now"}
                    </button>
                    <button
                      onClick={() => void toggleSelectedLike()}
                      aria-label="Me gusta"
                      className="group grid size-11 place-items-center rounded-full border border-white/40 bg-black/20 transition hover:border-red-500/70"
                    >
                      <Heart
                        size={18}
                        fill={liked ? "currentColor" : "none"}
                        className={liked ? "text-red-500" : "transition-colors group-hover:text-red-500"}
                      />
                    </button>
                  </div>
                </div>
              </div>
              <div className="hidden flex-col justify-between border-l border-border p-7 lg:flex">
                <div>
                  <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Because you watched</p>
                  <h2 className="mt-4 text-2xl font-semibold leading-tight tracking-[-0.04em]">Stories that stay with you after the credits.</h2>
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between border-t border-border pt-3 text-xs">
                    <span className="text-muted-foreground">Match</span><span className="font-[DM_Mono]">94%</span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-3 text-xs">
                    <span className="text-muted-foreground">Audio</span><span className="font-[DM_Mono]">EN / 5.1</span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-3 text-xs">
                    <span className="text-muted-foreground">Quality</span><span className="font-[DM_Mono]">4K UHD</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="mb-12">
              <div className="mb-5">
                <p className="mb-1 font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Browse / By format</p>
                <h2 className="text-2xl font-semibold tracking-[-0.045em]">Choose what you’re here for</h2>
              </div>
              <div className="grid grid-cols-2 border-l border-t border-border md:grid-cols-3 xl:grid-cols-6">
                {categoryCards.map(({ label, note, icon: CategoryIcon }) => (
                  <button
                    key={label}
                    onClick={() => selectFilter(label)}
                    className={`group min-h-32 border-b border-r border-border p-4 text-left transition md:min-h-36 ${
                      activeFilter === label ? "bg-foreground text-background" : "hover:bg-secondary"
                    }`}
                  >
                    <div className="flex h-full flex-col justify-between">
                      <CategoryIcon size={21} strokeWidth={1.6} />
                      <div>
                        <p className="text-sm font-semibold">{label}</p>
                        <p className={`mt-1 text-[11px] ${activeFilter === label ? "text-background/60" : "text-muted-foreground"}`}>{note}</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {shelves.map((shelf) => (
              <MediaSection
                key={shelf.type}
                title={shelf.title}
                eyebrow={shelf.eyebrow}
                items={visibleItems.filter((item) => item.type === shelf.type).slice(0, 5)}
                onChoose={chooseItem}
                progress={shelf.type === "Series"}
              />
            ))}
              </>
            ) : (
              <section className="space-y-8">
                <header className="rounded-xl border border-border bg-card p-6 md:p-8">
                  <p className="mb-2 font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                    Browse / {activeFilterOption.section}
                  </p>
                  <h1 className="text-3xl font-semibold tracking-[-0.05em] md:text-5xl">
                    {activeFilter === "Stream" ? "Live streams" : activeFilter}
                  </h1>
                  <p className="mt-3 max-w-xl text-sm text-muted-foreground">
                    {categoryDescriptions[activeFilter]}
                  </p>
                </header>
                {shelves.map((shelf) => (
                  <MediaSection
                    key={shelf.type}
                    title={activeFilter === "Stream" ? "Live now" : shelf.title}
                    eyebrow={shelf.eyebrow}
                    items={visibleItems.filter((item) => item.type === shelf.type).slice(0, 5)}
                    onChoose={chooseItem}
                    progress={shelf.type === "Series"}
                  />
                ))}
              </section>
            )}
              </>
            )}
          </div>
        </main>

        {detailsOpen && (
          <aside className="fixed bottom-[86px] right-0 top-[72px] z-20 hidden w-[304px] overflow-y-auto border-l border-border bg-background p-4 xl:block">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Now playing</span>
              <IconButton label="Close details" onClick={() => setDetailsOpen(false)}><X size={17} /></IconButton>
            </div>
            <div className="group aspect-[4/5] overflow-hidden rounded-lg bg-muted">
              <ImageWithFallback
                src={selected.image}
                alt={`${selected.title} cover`}
                className="size-full object-cover grayscale transition duration-500 group-hover:grayscale-0"
              />
            </div>
            <div className="mt-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold leading-tight tracking-[-0.035em]">{selected.title}</h2>
                {selectedArtistHref ? (
                  <a href={selectedArtistHref} className="mt-1 block text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{selected.creator}</a>
                ) : <p className="mt-1 text-xs text-muted-foreground">{selected.creator}</p>}
              </div>
              <IconButton label="Me gusta" active={liked} onClick={() => void toggleSelectedLike()}>
                <Heart
                  size={17}
                  fill={liked ? "currentColor" : "none"}
                  className={liked ? "text-red-500" : ""}
                />
              </IconButton>
            </div>
            <div className="mt-6 rounded-lg border border-border p-4">
              <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Up next</p>
              <div className="mt-4 flex gap-3">
                <ImageWithFallback
                  src={items[1].image}
                  alt=""
                  className="size-14 rounded-md object-cover grayscale transition duration-500 hover:grayscale-0"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{items[1].title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{items[1].type} · {items[1].meta}</p>
                </div>
              </div>
            </div>
            <button className="mt-3 flex w-full items-center justify-between rounded-lg border border-border p-4 text-left text-sm transition hover:bg-secondary">
              <span>View episode details</span><ChevronRight size={16} />
            </button>
          </aside>
        )}

        <footer className="fixed inset-x-0 bottom-0 z-40 grid h-[86px] grid-cols-[1fr_auto] items-center border-t border-border bg-background px-3 md:grid-cols-[1fr_1.4fr_1fr] md:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <ImageWithFallback
              src={selected.image}
              alt=""
              className="size-12 shrink-0 rounded-md object-cover grayscale transition duration-500 hover:grayscale-0"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{selected.title}</p>
              {selectedArtistHref ? (
                <a href={selectedArtistHref} className="block truncate text-[11px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{selected.creator}</a>
              ) : <p className="truncate text-[11px] text-muted-foreground">{selected.creator}</p>}
            </div>
            <button
              onClick={() => void toggleSelectedLike()}
              aria-label="Me gusta"
              className={`hidden text-muted-foreground transition-colors hover:text-red-500 sm:block ${
                liked ? "text-red-500" : ""
              }`}
            >
              <Heart size={16} fill={liked ? "currentColor" : "none"} />
            </button>
          </div>

          <div className="hidden flex-col items-center gap-1 md:flex">
            <div className="flex items-center gap-2">
              <IconButton label="Previous"><SkipBack size={17} fill="currentColor" /></IconButton>
              <button
                onClick={togglePlayback}
                aria-label={playing ? "Pause" : "Play"}
                className="grid size-10 place-items-center rounded-full bg-foreground text-background transition hover:scale-105 hover:bg-red-500 hover:text-white"
              >
                {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="translate-x-px" />}
              </button>
              <IconButton label="Next"><SkipForward size={17} fill="currentColor" /></IconButton>
            </div>
            <div className="flex w-full max-w-[520px] items-center gap-3 font-[DM_Mono] text-[9px] text-muted-foreground">
              <span>{audioSource ? formatClock(currentTime) : "18:24"}</span>
              {audioSource ? (
                <div className="group relative flex h-6 min-w-0 flex-1 items-center rounded-sm">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-between gap-px overflow-hidden"
                  >
                    {waveformBars.map((height, index) => {
                      const played =
                        audioDuration > 0 &&
                        (index + 0.5) / waveformBars.length <=
                          currentTime / audioDuration;
                      return (
                        <span
                          key={`${selected.trackId}-${index}`}
                          className={`h-auto w-px shrink-0 rounded-full transition-colors duration-150 ${
                            played
                              ? "bg-white group-hover:bg-red-500"
                              : "bg-white/40 group-hover:bg-red-500/70"
                          }`}
                          style={{ height: `${height}px` }}
                        />
                      );
                    })}
                  </div>
                  <input
                    type="range"
                    aria-label="Posición de reproducción"
                    min={0}
                    max={audioDuration || 1}
                    value={Math.min(currentTime, audioDuration || 0)}
                    disabled={!audioDuration}
                    onChange={(event) => {
                      const time = Number(event.currentTarget.value);
                      if (activeMediaRef.current) activeMediaRef.current.currentTime = time;
                      setCurrentTime(time);
                      savePlaybackSnapshot(selected, time);
                    }}
                    className="waveform-seek absolute inset-0 z-10 size-full cursor-pointer disabled:cursor-not-allowed"
                  />
                </div>
              ) : (
                <div className="h-px flex-1 bg-border"><div className="h-px w-[38%] bg-foreground" /></div>
              )}
              <span>{audioSource && audioDuration ? formatClock(audioDuration) : selected.meta}</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-1">
            <div className="hidden lg:flex"><IconButton label="Queue"><ListMusic size={18} /></IconButton></div>
            <div className="hidden sm:flex"><IconButton label="Picture in picture"><PictureInPicture2 size={17} /></IconButton></div>
            <IconButton label={muted ? "Unmute" : "Mute"} onClick={() => setMuted(!muted)}>
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </IconButton>
            <div className="hidden sm:flex"><IconButton label="Full screen"><Maximize2 size={17} /></IconButton></div>
            <button
              onClick={togglePlayback}
              className="ml-1 grid size-10 place-items-center rounded-full bg-foreground text-background transition-colors hover:bg-red-500 hover:text-white md:hidden"
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            </button>
          </div>
        </footer>

        <audio
          ref={audioRef}
          preload="metadata"
          className="hidden"
          onLoadedMetadata={(event) => {
            const duration = event.currentTarget.duration || 0;
            setAudioDuration(duration);
            const resumeAt = pendingResumeRef.current;
            if (resumeAt !== null) {
              const time = duration > 0 ? Math.min(resumeAt, duration) : resumeAt;
              event.currentTarget.currentTime = time;
              setCurrentTime(time);
              pendingResumeRef.current = null;
            }
          }}
          onTimeUpdate={(event) => {
            const time = event.currentTarget.currentTime;
            setCurrentTime(time);
            if (selected.trackId) savePlaybackSnapshot(selected, time);
          }}
          onPlay={() => {
            setPlaying(true);
            if (selected.trackId) {
              void recordTrackPlay(selected.trackId).catch((error: unknown) => {
                console.error("No se pudo registrar la escucha:", error);
              });
            }
          }}
          onEnded={() => {
            setPlaying(false);
            clearPlaybackSnapshot();
          }}
          onError={() => {
            if (selected.trackId) {
              setPlaying(false);
              setAudioError("No se pudo cargar el archivo de audio subido.");
            }
          }}
        />

        <video
          ref={videoRef}
          preload="metadata"
          playsInline
          className={isVideoSelected && audioSource ? "fixed bottom-[96px] right-4 z-30 aspect-video w-[min(360px,calc(100vw-2rem))] rounded-xl border border-border bg-black object-contain shadow-2xl xl:right-[320px]" : "hidden"}
          onLoadedMetadata={(event) => {
            const duration = event.currentTarget.duration || 0;
            setAudioDuration(duration);
            const resumeAt = pendingResumeRef.current;
            if (resumeAt !== null) {
              const time = duration > 0 ? Math.min(resumeAt, duration) : resumeAt;
              event.currentTarget.currentTime = time;
              setCurrentTime(time);
              pendingResumeRef.current = null;
            }
          }}
          onTimeUpdate={(event) => {
            const time = event.currentTarget.currentTime;
            setCurrentTime(time);
            if (selected.trackId) savePlaybackSnapshot(selected, time);
          }}
          onPlay={() => {
            setPlaying(true);
            if (selected.trackId) {
              void recordTrackPlay(selected.trackId).catch((error: unknown) => {
                console.error("No se pudo registrar la reproducción:", error);
              });
            }
          }}
          onEnded={() => {
            setPlaying(false);
            clearPlaybackSnapshot();
          }}
          onError={() => {
            if (selected.trackId) {
              setPlaying(false);
              setAudioError("No se pudo cargar el vídeo subido.");
            }
          }}
        />

        {audioError && (
          <p
            role="alert"
            className="fixed bottom-[94px] left-4 z-50 rounded-lg border border-red-500/30 bg-background px-4 py-2 text-sm text-red-500 shadow-lg"
          >
            {audioError}
          </p>
        )}

        {directMessagesOpen && <DirectMessagesPanel onClose={() => setDirectMessagesOpen(false)} />}

        {audioSettingsOpen && (
          <div
            className="fixed inset-0 z-[60] grid place-items-center bg-black/50 p-4"
            onClick={() => setAudioSettingsOpen(false)}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="audio-settings-title"
              className="w-full max-w-md space-y-6 rounded-xl border border-border bg-background p-6 text-foreground shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                    Reproducción
                  </p>
                  <h2 id="audio-settings-title" className="mt-2 text-2xl font-semibold">
                    Ajustes de audio
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Cerrar ajustes de audio"
                  onClick={() => setAudioSettingsOpen(false)}
                  className="grid size-9 place-items-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="audio-volume" className="text-sm font-medium">Volumen</label>
                  <span className="font-[DM_Mono] text-xs text-muted-foreground">
                    {muted ? "Silenciado" : `${Math.round(volume * 100)}%`}
                  </span>
                </div>
                <input
                  id="audio-volume"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(event) => {
                    const nextVolume = Number(event.currentTarget.value);
                    setVolume(nextVolume);
                    if (nextVolume > 0) setMuted(false);
                  }}
                  className="h-1 w-full cursor-pointer accent-foreground"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="audio-playback-rate" className="text-sm font-medium">
                  Velocidad de reproducción
                </label>
                <select
                  id="audio-playback-rate"
                  value={playbackRate}
                  onChange={(event) => setPlaybackRate(Number(event.currentTarget.value))}
                  className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
                >
                  <option value={0.75}>0.75×</option>
                  <option value={1}>Normal</option>
                  <option value={1.25}>1.25×</option>
                  <option value={1.5}>1.5×</option>
                  <option value={2}>2×</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setMuted((current) => !current)}
                className="w-full rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition hover:bg-secondary"
              >
                {muted ? "Activar sonido" : "Silenciar"}
              </button>
              <p className="text-xs text-muted-foreground">
                Estos ajustes se aplican al audio subido que reproduzcas en esta página.
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

function LibraryPage({
  examples,
  onChoose,
}: {
  examples: MediaItem[];
  onChoose: (item: MediaItem) => void;
}) {
  const [user, setUser] = useState<AuthUser | null>(() => getCurrentUser());
  const [playlists, setPlaylists] = useState<UserPlaylist[]>([]);
  const [albums, setAlbums] = useState<StudioAlbum[]>([]);
  const [releases, setReleases] = useState<StudioRelease[]>([]);
  const [tracks, setTracks] = useState<CatalogTrack[]>([]);
  const [availableTracks, setAvailableTracks] = useState<CatalogTrack[]>([]);
  const [following, setFollowing] = useState<ArtistDirectoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playlistTitle, setPlaylistTitle] = useState("");
  const [playlistDescription, setPlaylistDescription] = useState("");
  const [playlistTrackId, setPlaylistTrackId] = useState("");
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);

  async function submitPlaylist(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!playlistTitle.trim() || creatingPlaylist) return;
    setCreatingPlaylist(true);
    setError(null);
    try {
      const created = await createPlaylist({ title: playlistTitle.trim(), description: playlistDescription.trim() || undefined, track_ids: playlistTrackId ? [Number(playlistTrackId)] : [] });
      setPlaylists((current) => [created, ...current]);
      if (playlistTrackId) {
        const selectedTrack = availableTracks.find((track) => track.id === Number(playlistTrackId));
        if (selectedTrack) setTracks((current) => [...current.filter((track) => track.id !== selectedTrack.id), selectedTrack]);
      }
      setPlaylistTitle("");
      setPlaylistDescription("");
      setPlaylistTrackId("");
    } catch (playlistError) {
      setError(errorMessage(playlistError));
    } finally {
      setCreatingPlaylist(false);
    }
  }

  useEffect(() => {
    const syncUser = () => setUser(getCurrentUser());
    window.addEventListener("auth-session-changed", syncUser);
    window.addEventListener("storage", syncUser);
    return () => {
      window.removeEventListener("auth-session-changed", syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setPlaylists([]);
      setAlbums([]);
      setReleases([]);
      setTracks([]);
      setFollowing([]);
      setError(null);
      setLoading(false);
      return;
    }

    let active = true;
    const canListReleases = ["ARTIST", "ADMIN"].includes(
      user.role?.toUpperCase() ?? "",
    );

    async function loadPersonalContent() {
      setLoading(true);
      setError(null);
      const [playlistResult, albumResult, releaseResult, followingResult] = await Promise.allSettled([
        fetchMyPlaylists(),
        fetchAlbums(),
        canListReleases ? fetchStudioReleases() : Promise.resolve([]),
        fetchMyFollowing(),
      ] as const);

      if (!active) return;

      const errors: string[] = [];
      let ownedPlaylists: UserPlaylist[] = [];
      if (playlistResult.status === "fulfilled") {
        ownedPlaylists = playlistResult.value.filter(
          (playlist) => playlist.user_id === Number(user.id),
        );
        setPlaylists(ownedPlaylists);
      } else {
        setPlaylists([]);
        errors.push(errorMessage(playlistResult.reason));
      }

      if (albumResult.status === "fulfilled") {
        setAlbums(
          albumResult.value.filter((album) => album.owner_id === Number(user.id)),
        );
      } else {
        setAlbums([]);
        errors.push(errorMessage(albumResult.reason));
      }

      if (releaseResult.status === "fulfilled") {
        setReleases(releaseResult.value);
      } else {
        setReleases([]);
        errors.push(errorMessage(releaseResult.reason));
      }

      if (followingResult.status === "fulfilled") {
        setFollowing(followingResult.value);
      } else {
        setFollowing([]);
        errors.push(errorMessage(followingResult.reason));
      }

      const trackIds = new Set(
        ownedPlaylists.flatMap((playlist) => playlist.tracks.map((track) => track.track_id)),
      );
      try {
        const catalogTracks = await fetchCatalogTracks();
        if (!active) return;
        setTracks(catalogTracks.filter((track) => trackIds.has(track.id)));
        setAvailableTracks(catalogTracks);
      } catch (trackError) {
        if (!active) return;
        setTracks([]);
        setAvailableTracks([]);
        errors.push(errorMessage(trackError));
      }

      if (active) {
        setError(errors.length ? errors.join(" ") : null);
        setLoading(false);
      }
    }

    void loadPersonalContent();
    return () => {
      active = false;
    };
  }, [user?.id, user?.role]);

  const tracksById = useMemo(
    () => new Map(tracks.map((track) => [track.id, track])),
    [tracks],
  );
  const releaseItems = releases.map((release) => ({
    ...studioReleaseToMediaItem(release),
  }));
  return (
    <div className="space-y-12">
      <header className="border-b border-border pb-6">
        <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Tu espacio
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-0.05em]">Biblioteca</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tu contenido y una selección de creadores y títulos para descubrir.
        </p>
      </header>

      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-1 font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              Contenido personal
            </p>
            <h2 className="text-2xl font-semibold tracking-[-0.045em]">Tu contenido</h2>
          </div>
          <span className="rounded-full border border-border px-3 py-1 font-[DM_Mono] text-[9px] uppercase text-muted-foreground">
            Sincronizado con tu cuenta
          </span>
        </div>

        {!user && (
          <p className="mb-5 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
            Inicia sesión para ver tus álbumes, playlists y el contenido que has publicado.
          </p>
        )}
        {error && (
          <p role="alert" className="mb-5 rounded-lg border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-500">
            No se pudo cargar parte de tu contenido: {error}
          </p>
        )}
        {loading && (
          <p className="mb-5 rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
            Cargando tu biblioteca…
          </p>
        )}

        {albums.length > 0 && (
          <section className="mb-8">
            <div className="mb-4">
              <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Álbumes guardados en backend
              </p>
              <h3 className="mt-1 text-lg font-semibold">Tus álbumes</h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {albums.map((album) => {
                const firstTrack = album.tracks[0];
                return (
                  <article
                    key={album.id}
                    className="flex min-w-0 items-center gap-4 rounded-lg border border-border bg-card p-4"
                  >
                    {album.images[0]?.url ? (
                      <img
                        src={album.images[0].url}
                        alt=""
                        className="size-16 shrink-0 rounded-md object-cover"
                      />
                    ) : (
                      <div className="grid size-16 shrink-0 place-items-center rounded-md bg-secondary text-muted-foreground">
                        <Disc3 size={22} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate text-sm font-semibold">{album.title}</h4>
                      <p className="mt-1 truncate text-xs text-muted-foreground">{album.artist}</p>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {album.tracks_count} pistas · {album.status}
                      </p>
                    </div>
                    {firstTrack && (
                      <button
                        type="button"
                        aria-label={`Reproducir ${firstTrack.title}`}
                        onClick={() => onChoose(studioReleaseToMediaItem(firstTrack))}
                        className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-background transition hover:opacity-80"
                      >
                        <Play size={14} fill="currentColor" />
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <section className="mb-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Tu colección</p>
              <h3 className="mt-1 text-lg font-semibold">Playlists</h3>
            </div>
            {playlists.length > 0 && <span className="text-xs text-muted-foreground">{playlists.length} listas</span>}
          </div>
          {user && (
            <form onSubmit={submitPlaylist} className="mb-4 grid gap-2 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_1fr_auto]">
              <input aria-label="Nombre de la playlist" value={playlistTitle} onChange={(event) => setPlaylistTitle(event.target.value)} placeholder="Nombre de la playlist" maxLength={120} className="h-10 min-w-0 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-foreground" />
              <input aria-label="Descripción de la playlist" value={playlistDescription} onChange={(event) => setPlaylistDescription(event.target.value)} placeholder="Descripción (opcional)" maxLength={500} className="h-10 min-w-0 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-foreground" />
              <select aria-label="Primera pista" value={playlistTrackId} onChange={(event) => setPlaylistTrackId(event.target.value)} className="h-10 min-w-0 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-foreground sm:col-span-2">
                <option value="">Crear vacía (sin pista inicial)</option>
                {availableTracks.map((track) => <option key={track.id} value={track.id}>{track.title} · {track.artist}</option>)}
              </select>
              <button type="submit" disabled={!playlistTitle.trim() || creatingPlaylist} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-foreground px-4 text-sm font-semibold text-background transition hover:bg-red-500 disabled:opacity-40"><Plus size={15} />{creatingPlaylist ? "Creando…" : "Crear playlist"}</button>
            </form>
          )}
          {playlists.length === 0 && user && !loading && <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">Aún no tienes playlists. Crea una arriba para empezar a organizar tus pistas.</p>}
          {!user && <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">Inicia sesión para ver y crear tus playlists.</p>}
        </section>

        {playlists.length > 0 && (
          <section className="mb-8">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {playlists.map((playlist) => {
                const firstTrack = playlist.tracks
                  .slice()
                  .sort((a, b) => a.position - b.position)
                  .map(({ track_id }) => tracksById.get(track_id))
                  .find((track): track is CatalogTrack => Boolean(track));
                const playlistItem = firstTrack ? catalogTrackToMediaItem(firstTrack) : null;

                return (
                  <article
                    key={playlist.id}
                    className="flex min-w-0 items-center gap-4 rounded-lg border border-border bg-card p-4"
                  >
                    {firstTrack?.images[0]?.url ? (
                      <img
                        src={firstTrack.images[0].url}
                        alt=""
                        className="size-16 shrink-0 rounded-md object-cover"
                      />
                    ) : (
                      <div className="grid size-16 shrink-0 place-items-center rounded-md bg-secondary text-muted-foreground">
                        <ListMusic size={22} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate text-sm font-semibold">{playlist.title}</h4>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {playlist.description || `${playlist.tracks.length} pistas`}
                      </p>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {playlist.tracks.length} pistas · {playlist.is_public ? "Pública" : "Privada"}
                      </p>
                    </div>
                    {playlistItem && (
                      <button
                        type="button"
                        aria-label={`Reproducir ${firstTrack.title}`}
                        onClick={() => onChoose(playlistItem)}
                        className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-background transition hover:opacity-80"
                      >
                        <Play size={14} fill="currentColor" />
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {releaseItems.length > 0 && (
          <MediaSection
            title="Tus lanzamientos"
            eyebrow="Contenido publicado por ti"
            items={releaseItems}
            onChoose={onChoose}
          />
        )}

        {user && !loading && albums.length === 0 && playlists.length === 0 && releaseItems.length === 0 && !error && (
          <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">
            Aún no hay álbumes, playlists ni contenido publicado asociado a tu cuenta.
          </p>
        )}
      </section>

      <section>
        <div className="mb-5">
          <p className="mb-1 font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            Seguimiento guardado en tu cuenta
          </p>
          <h2 className="text-2xl font-semibold tracking-[-0.045em]">Creadores que sigues</h2>
        </div>
        {!user ? (
          <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">
            Inicia sesión para ver los artistas que sigues.
          </p>
        ) : following.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">
            Aún no sigues a ningún artista. Encuentra creadores en Discover.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {following.map((artist) => (
              <a
                key={artist.id}
                href={`/artists/${artist.slug}`}
                className="flex items-center gap-3 rounded-lg border border-border bg-card p-4 transition hover:border-foreground"
              >
                <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary font-[DM_Mono] text-sm">
                  {artist.images[0]?.url ? (
                    <img src={artist.images[0].url} alt="" className="size-full object-cover" />
                  ) : (
                    artist.display_name.slice(0, 1).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold">{artist.display_name}</h3>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {artist.creator_type} · {artist.followers_total} seguidores
                  </p>
                </div>
                <UsersRound size={15} className="ml-auto shrink-0 text-muted-foreground" />
              </a>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center gap-2">
          <Heart size={16} className="text-red-500" />
          <h2 className="text-2xl font-semibold tracking-[-0.045em]">Te gusta</h2>
        </div>
        <p className="mb-5 text-xs text-muted-foreground">
          Ejemplos de contenido. Los likes todavía no se guardan en el backend.
        </p>
        <MediaSection
          title="Recomendaciones guardadas"
          eyebrow="Ejemplos · sincronización pendiente"
          items={examples.slice(0, 5)}
          onChoose={onChoose}
        />
      </section>
    </div>
  );
}

function mediaType(kind: StudioRelease["media_kind"]): MediaItem["type"] {
  switch (kind) {
    case "VIDEO":
      return "Movie";
    case "PODCAST":
      return "Podcast";
    case "AUDIOBOOK":
      return "Audiobook";
    default:
      return "Music";
  }
}

function catalogTrackToMediaItem(track: CatalogTrack): MediaItem {
  return studioReleaseToMediaItem(track);
}

function studioReleaseToMediaItem(track: StudioRelease): MediaItem {
  return {
    title: track.title,
    creator: track.artist,
    type: mediaType(track.media_kind),
    image: track.images[0]?.url ?? "",
    meta: track.duration_secs > 0 ? formatDuration(track.duration_secs) : track.media_kind,
    status: track.status,
    artistId: track.owner_id ?? undefined,
    trackId: track.source_kind === "LOCAL" ? track.id : undefined,
  };
}

function formatClock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function formatDuration(durationSecs: number): string {
  const hours = Math.floor(durationSecs / 3600);
  const minutes = Math.floor((durationSecs % 3600) / 60);
  const seconds = durationSecs % 60;
  return hours > 0
    ? `${hours}h ${minutes}m`
    : `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Error inesperado.";
}

function MediaSection({
  title,
  eyebrow,
  items,
  onChoose,
  progress = false,
}: {
  title: string;
  eyebrow: string;
  items: MediaItem[];
  onChoose: (item: MediaItem) => void;
  progress?: boolean;
}) {
  const typeIcons = {
    Music: Music2,
    Movie: Clapperboard,
    Series: Play,
    Podcast: Mic2,
    Audiobook: BookOpen,
    Live: Radio,
  };

  return (
    <section className="mb-11">
      <div className="mb-5 flex items-end justify-between">
        <div>
          <p className="mb-1 font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{eyebrow}</p>
          <h2 className="text-2xl font-semibold tracking-[-0.045em]">{title}</h2>
        </div>
        <button className="text-xs font-semibold text-muted-foreground transition hover:text-foreground">View all</button>
      </div>
      {items.length === 0 ? (
        <div className="grid h-40 place-items-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
          No titles found. Try another search.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {items.map((item) => {
            const TypeIcon = typeIcons[item.type];
            return (
              <article
                key={`${item.type}:${item.title}:${item.creator}`}
                role="button"
                tabIndex={0}
                onClick={() => onChoose(item)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") onChoose(item);
                }}
                className="group min-w-0 cursor-pointer text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
              >
                <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-muted">
                  <ImageWithFallback
                    src={item.image}
                    alt={`${item.title} artwork`}
                    className="size-full object-cover grayscale transition duration-500 group-hover:scale-[1.03] group-hover:grayscale-0"
                  />
                  <span className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-black/70 px-2 py-1 font-[DM_Mono] text-[9px] uppercase tracking-wider text-white backdrop-blur">
                    <TypeIcon size={10} /> {item.type}
                  </span>
                  <span className="absolute bottom-2 right-2 grid size-9 translate-y-2 place-items-center rounded-full bg-white text-black opacity-0 shadow-xl transition group-hover:translate-y-0 group-hover:opacity-100">
                    <Play size={15} fill="currentColor" />
                  </span>
                  {progress && (
                    <div className="absolute inset-x-2 bottom-2 h-0.5 bg-white/30">
                      <div className="h-full w-[44%] bg-white" />
                    </div>
                  )}
                </div>
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold">{item.title}</h3>
                    <p className="mt-1 truncate text-xs text-muted-foreground">{item.creator}</p>
                  </div>
                  {item.status && (
                    <span className="shrink-0 rounded-full border border-border px-2 py-1 font-[DM_Mono] text-[9px] uppercase text-muted-foreground">
                      {item.status}
                    </span>
                  )}
                  <button aria-label={`More options for ${item.title}`} onClick={(event) => event.stopPropagation()} className="shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100">
                    <MoreHorizontal size={17} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const syncPathname = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", syncPathname);
    return () => window.removeEventListener("popstate", syncPathname);
  }, []);

  const artistPath = pathname.match(/^\/artists\/([^/]+)\/?$/);
  if (artistPath) {
    if (/^\d+$/.test(artistPath[1])) {
      return <ArtistPublicProfile userId={Number(artistPath[1])} />;
    }
    return <PublicProfileBySlug slug={artistPath[1]} />;
  }
  const artistSlugRoute = pathname.match(/^\/([^/]+)\/?$/);
  if (artistSlugRoute && artistSlugRoute[1] !== "artists") {
    return <PublicProfileBySlug slug={artistSlugRoute[1]} />;
  }
  return <MediaApp />;
}

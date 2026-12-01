import { useMemo, useState } from "react";
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Headphones,
  Heart,
  Home,
  Library,
  LayoutGrid,
  ListMusic,
  Maximize2,
  Mic2,
  Moon,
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
  Sun,
  Tv2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ImageWithFallback } from "@/app/components/figma/ImageWithFallback";
import { AccountMenu } from "@/app/components/account-menu";
import { UserProfile } from "@/app/components/user-profile";
import { startThemeTransition } from "@/lib/theme-transition";

type MediaItem = {
  title: string;
  creator: string;
  type: "Music" | "Movie" | "Series" | "Podcast" | "Audiobook" | "Live";
  image: string;
  meta: string;
};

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
  { label: "Live", section: "VIDEO", icon: Radio },
  { label: "Podcasts", section: "PODCAST", icon: Mic2 },
  { label: "Audiobooks", section: "AUDIOBOOK", icon: BookOpen },
];

const filters = filterOptions.map(({ label }) => label);

function matchesFilter(item: MediaItem, filter: string) {
  return (
    filter === "All" ||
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
        active ? "bg-foreground text-background" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

export default function App() {
  const [dark, setDark] = useState(true);
  const [activeFilter, setActiveFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<MediaItem>(items[0]);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [liked, setLiked] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      const filterMatch = matchesFilter(item, activeFilter);
      const searchMatch = `${item.title} ${item.creator} ${item.type}`
        .toLowerCase()
        .includes(query.toLowerCase());
      return filterMatch && searchMatch;
    });
  }, [activeFilter, query]);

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
      activeFilter === shelf.type ||
      activeFilter === `${shelf.type}s`,
  );

  const categoryCards = [
    { label: "Music", note: "Albums & singles", icon: Music2 },
    { label: "Movies", note: "Films & documentaries", icon: Clapperboard },
    { label: "Series", note: "Shows & originals", icon: Tv2 },
    { label: "Live", note: "Events & broadcasts", icon: Radio },
    { label: "Podcasts", note: "Talks & stories", icon: Mic2 },
    { label: "Audiobooks", note: "Books, read aloud", icon: Headphones },
  ];

  const activeFilterOption =
    filterOptions.find(({ label }) => label === activeFilter) ?? filterOptions[0];
  const ActiveFilterIcon = activeFilterOption.icon;

  const selectFilter = (filter: string) => {
    setActiveFilter(filter);
    if (filter === "All" || matchesFilter(selected, filter)) return;

    const nextSelected = items.find((item) => matchesFilter(item, filter));
    if (nextSelected) {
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
    setSelected(item);
    setDetailsOpen(true);
    setPlaying(true);
    setLiked(false);
  };

  return (
    <div className={dark ? "dark" : ""}>
      <div className="h-dvh min-h-[640px] overflow-hidden bg-background font-[Manrope] text-foreground selection:bg-foreground selection:text-background">
        <header className="fixed inset-x-0 top-0 z-30 flex h-[72px] items-center gap-3 border-b border-border bg-background px-3 md:px-5">
          <div className="flex w-[220px] shrink-0 items-center gap-3 lg:w-[252px]">
            <div className="grid size-9 place-items-center rounded-full bg-foreground text-background">
              <ActiveFilterIcon size={17} strokeWidth={1.8} className="text-red-500" />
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

          <label className="relative mx-auto flex h-11 w-full max-w-[620px] items-center rounded-full border border-border bg-card px-4 transition focus-within:border-foreground">
            <Search size={18} className="shrink-0 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search anything"
              className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground"
            />
            <kbd className="hidden rounded border border-border px-2 py-0.5 font-[DM_Mono] text-[10px] text-muted-foreground sm:block">⌘ K</kbd>
          </label>

          <div className="flex w-auto shrink-0 items-center justify-end gap-1 lg:w-[276px]">
            <IconButton
              label={dark ? "Use light mode" : "Use dark mode"}
              onClick={(event) =>
                startThemeTransition(() => setDark((current) => !current), event)
              }
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </IconButton>
            <div className="hidden sm:block">
              <IconButton label="Notifications">
                <Bell size={18} />
              </IconButton>
            </div>
            <AccountMenu
              onOpenProfile={() => {
                setProfileOpen(true);
              }}
            />
          </div>
        </header>

        <aside className="fixed bottom-[86px] left-0 top-[72px] z-20 hidden w-[76px] flex-col items-center border-r border-border bg-background py-4 md:flex">
          <nav
            className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none]"
            aria-label="Primary"
          >
            <IconButton label="Home" active={activeFilter === "All"} onClick={() => selectFilter("All")}><Home size={20} /></IconButton>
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
            <IconButton label="Library"><Library size={20} /></IconButton>
            <IconButton label="Discover" onClick={() => selectFilter("All")}>
              <Sparkles size={20} />
            </IconButton>
          </nav>
          <div className="my-3 h-px w-8 shrink-0 bg-border" />
          <IconButton label="Audio settings"><SlidersHorizontal size={20} /></IconButton>
          <IconButton label="Add content"><Plus size={20} /></IconButton>
        </aside>

        <main
          className={`absolute bottom-[86px] left-0 right-0 top-[72px] overflow-y-auto md:left-[76px] ${
            detailsOpen ? "xl:right-[304px]" : ""
          }`}
        >
          <div className="mx-auto max-w-[1500px] px-4 pb-14 pt-5 md:px-7">
            {profileOpen ? (
              <UserProfile onClose={() => setProfileOpen(false)} />
            ) : (
              <>
            <div className="mb-7 flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
              {filters.map((filter) => (
                <button
                  key={filter}
                  onClick={() => selectFilter(filter)}
                  className={`whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition ${
                    activeFilter === filter
                      ? "border-red-500/60 bg-foreground text-background"
                      : "border-border bg-transparent text-muted-foreground hover:border-foreground hover:text-foreground"
                  }`}
                >
                  {activeFilter === filter && <span aria-hidden className="mr-2 inline-block size-1.5 rounded-full bg-red-500" />}
                  {filter}
                </button>
              ))}
            </div>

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
                  <p className="mt-4 text-sm text-white/70">{selected.creator} · {selected.meta}</p>
                  <div className="mt-6 flex items-center gap-3">
                    <button
                      onClick={() => setPlaying(!playing)}
                      className="flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-black transition hover:bg-white/80"
                    >
                      {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
                      {selected.type === "Live" ? "Watch live" : playing ? "Pause" : "Play now"}
                    </button>
                    <button
                      onClick={() => setLiked(!liked)}
                      aria-label="Save to library"
                      className="grid size-11 place-items-center rounded-full border border-white/40 bg-black/20 transition hover:border-white"
                    >
                      <Heart size={18} fill={liked ? "currentColor" : "none"} />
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
                <p className="mt-1 text-xs text-muted-foreground">{selected.creator}</p>
              </div>
              <IconButton label="Like" active={liked} onClick={() => setLiked(!liked)}><Heart size={17} fill={liked ? "currentColor" : "none"} /></IconButton>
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
              <p className="truncate text-[11px] text-muted-foreground">{selected.creator}</p>
            </div>
            <button onClick={() => setLiked(!liked)} aria-label="Like" className="hidden text-muted-foreground hover:text-foreground sm:block">
              <Heart size={16} fill={liked ? "currentColor" : "none"} />
            </button>
          </div>

          <div className="hidden flex-col items-center gap-2 md:flex">
            <div className="flex items-center gap-2">
              <IconButton label="Previous"><SkipBack size={17} fill="currentColor" /></IconButton>
              <button
                onClick={() => setPlaying(!playing)}
                aria-label={playing ? "Pause" : "Play"}
                className="grid size-10 place-items-center rounded-full bg-foreground text-background transition hover:scale-105"
              >
                {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="translate-x-px" />}
              </button>
              <IconButton label="Next"><SkipForward size={17} fill="currentColor" /></IconButton>
            </div>
            <div className="flex w-full max-w-[520px] items-center gap-3 font-[DM_Mono] text-[9px] text-muted-foreground">
              <span>18:24</span>
              <div className="h-px flex-1 bg-border"><div className="h-px w-[38%] bg-foreground" /></div>
              <span>{selected.meta}</span>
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
              onClick={() => setPlaying(!playing)}
              className="ml-1 grid size-10 place-items-center rounded-full bg-foreground text-background md:hidden"
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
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
                key={item.title}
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

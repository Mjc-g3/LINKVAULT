import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  type RefObject,
  type ChangeEvent,
} from 'react'
import './App.css'

import ShinyText from './ShinyText'
import BorderGlow from './BorderGlow'
import GradientWaves from './GradientWaves'
import Galaxy from './Galaxy'
import CommandPalette from './CommandPalette'
import {
  supabase,
  clearGitHubToken,
  ensureEditingToken,
  hasGitHubToken,
  saveLibraryData,
  setGitHubToken,
  testGitHubConnection,
} from './supabase'
import {
  getWebsiteHostname,
  parseQuery,
  scoreWebsite,
  tagQuery,
  type Category,
  type Website,
} from './library'
import {
  buildLibraryIndex,
  fetchSiteInfo,
  nameFromTitle,
  organizeWebsite,
  type SiteInfo,
} from './auto-organize'

type LookupState = 'idle' | 'loading' | 'done' | 'failed'

type AutoFields = {
  name: boolean
  description: boolean
  category: boolean
  tags: boolean
}

const NO_EDITED_FIELDS: AutoFields = {
  name: false,
  description: false,
  category: false,
  tags: false,
}

import {
  Folder,
  ArrowRight,
  ExternalLink,
  Search,
  MoreHorizontal,
  Plus,
  Lock,
  Unlock,
  icons,
} from 'lucide-react'

import {
  downloadBackup,
  type BackupData,
} from './backup'

import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'

import {
  SortableContext,
  arrayMove,
  useSortable,
  rectSortingStrategy,
} from '@dnd-kit/sortable'

import { CSS } from '@dnd-kit/utilities'


type SortMode = 'name' | 'added' | 'manual'

type SyncStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

const SYNC_DELAY_MS = 2000
const MAX_CARD_TAGS = 2

const nameCollator = new Intl.Collator('nb', {
  sensitivity: 'base',
  numeric: true,
})


type SortableWebsiteCardProps = {
  site: Website
  openMenuId: number | null
  setOpenMenuId: Dispatch<SetStateAction<number | null>>
  toggleFavorite: (id: number) => void
  openEditModal: (site: Website) => void
  deleteWebsite: (id: number) => void
  menuRef: RefObject<HTMLDivElement | null>
  animateGlow: boolean
  draggable: boolean
  canEdit: boolean
  onTagClick: (tag: string) => void
  onCategoryClick: (category: string) => void
}

function SortableWebsiteCard({
  site,
  openMenuId,
  setOpenMenuId,
  toggleFavorite,
  openEditModal,
  deleteWebsite,
  menuRef,
  animateGlow,
  draggable,
  canEdit,
  onTagClick,
  onCategoryClick,
}: SortableWebsiteCardProps) {
  const [descriptionExpanded, setDescriptionExpanded] = useState(false)
  const [descriptionOverflows, setDescriptionOverflows] = useState(false)
  const descriptionRef = useRef<HTMLParagraphElement | null>(null)

  useEffect(() => {
    const description = descriptionRef.current
    if (!description || descriptionExpanded) return

    const checkOverflow = () => {
      setDescriptionOverflows(
        description.scrollHeight > description.clientHeight + 1,
      )
    }

    checkOverflow()

    const observer = new ResizeObserver(checkOverflow)
    observer.observe(description)

    return () => observer.disconnect()
  }, [site.description, descriptionExpanded])

const {
  attributes,
  listeners,
  setNodeRef,
  setActivatorNodeRef,
  transform,
  transition,
  isDragging,
} = useSortable({ id: site.id, disabled: !draggable })

  const visibleTags = descriptionExpanded
    ? site.tags
    : site.tags.slice(0, MAX_CARD_TAGS)
  const hiddenTagCount = site.tags.length - visibleTags.length

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
  }

  return (
    <article
  ref={setNodeRef}
  style={style}
  className={
    descriptionExpanded
      ? 'website-card-wrapper expanded'
      : 'website-card-wrapper'
  }
>
  <BorderGlow
    className={
      descriptionExpanded
        ? 'website-card expanded'
        : 'website-card'
    }
    animated={animateGlow}
  >
    <div
      className="website-card-inner"
      onClick={() =>
        window.open(
          site.url,
          '_blank',
          'noopener,noreferrer',
        )
      }
    >
      <div className="card-top">
        {draggable && (
          <div
            ref={setActivatorNodeRef}
            className="drag-handle"
            {...attributes}
            {...listeners}
            onClick={(event) => event.stopPropagation()}
            title="Drag to reorder"
          >
            ⋮⋮
          </div>
        )}

        <img
          src={`https://www.google.com/s2/favicons?domain=${site.url}&sz=64`}
          alt=""
        />

        {canEdit && (
        <div className="card-controls">
          <button
            className="favorite-button"
            onClick={(event) => {
              event.stopPropagation()
              toggleFavorite(site.id)
            }}
            title={
              site.favorite
                ? 'Remove from favorites'
                : 'Add to favorites'
            }
          >
            {site.favorite ? '★' : '☆'}
          </button>

          <div
            className="menu-wrapper"
            ref={openMenuId === site.id ? menuRef : null}
          >
            <button
              className="menu-button"
              title="More options"
              onClick={(event) => {
                event.stopPropagation()

                setOpenMenuId(
                  openMenuId === site.id ? null : site.id,
                )
              }}
            >
              ⋯
            </button>

            {openMenuId === site.id && (
              <div
                className="card-menu"
                onClick={(event) => event.stopPropagation()}
              >
                <button
                  onClick={() => {
                    window.open(
                      site.url,
                      '_blank',
                      'noopener,noreferrer',
                    )
                    setOpenMenuId(null)
                  }}
                >
                  Open website
                </button>

                <button
                  onClick={() => {
                    openEditModal(site)
                    setOpenMenuId(null)
                  }}
                >
                  Edit
                </button>

                <div className="menu-divider" />

                <button
                  className="delete-menu-item"
                  onClick={() => {
                    setOpenMenuId(null)
                    deleteWebsite(site.id)
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
        )}
      </div>

      <h2>{site.name}</h2>

      <p
        ref={descriptionRef}
        className={
          descriptionExpanded
            ? 'card-description expanded'
            : 'card-description'
        }
      >
        {site.description || 'No description provided.'}
      </p>

      {(descriptionOverflows || descriptionExpanded) && (
        <button
          type="button"
          className="description-toggle"
          onClick={(event) => {
            event.stopPropagation()
            setDescriptionExpanded((expanded) => !expanded)
          }}
        >
          {descriptionExpanded ? 'Show less' : 'Show more'}
        </button>
      )}

      <div className="badges">
        <button
          type="button"
          className="category-badge"
          title={`Open ${site.category}`}
          onClick={(event) => {
            event.stopPropagation()
            onCategoryClick(site.category)
          }}
        >
          {site.category}
        </button>

        {visibleTags.map((tag) => (
          <button
            type="button"
            className="tag-badge"
            key={tag}
            title={`Show all links tagged #${tag}`}
            onClick={(event) => {
              event.stopPropagation()
              onTagClick(tag)
            }}
          >
            #{tag}
          </button>
        ))}

        {hiddenTagCount > 0 && (
          <span
            className="tag-badge"
            title={site.tags.slice(MAX_CARD_TAGS).join(', ')}
          >
            +{hiddenTagCount}
          </span>
        )}
      </div>

    </div>
  </BorderGlow>
</article>
  )
}

type CategoryRowProps = {
  item: Category
  selectedCategory: string
  setSelectedCategory: (category: string) => void
  openCategoryMenu: string | null
  setOpenCategoryMenu: Dispatch<SetStateAction<string | null>>
  renameCategory: (category: string) => void
  deleteCategory: (category: string) => void
  categoryMenuRef: RefObject<HTMLDivElement | null>
  canEdit: boolean
}

function CategoryRow({
  item,
  selectedCategory,
  setSelectedCategory,
  openCategoryMenu,
  setOpenCategoryMenu,
  renameCategory,
  deleteCategory,
  categoryMenuRef,
  canEdit,
}: CategoryRowProps) {
  return (
    <div className="category-row">
      <button
  className={
    selectedCategory === item.name
      ? 'category-select active'
      : 'category-select'
  }
  onClick={() => setSelectedCategory(item.name)}
>
  {(() => {
    const Icon =
  iconOptions[item.icon as keyof typeof iconOptions] ?? Folder

    return (
      <>
        <Icon
          className="category-icon"
          size={17}
          strokeWidth={1.8}
        />

        <span>{item.name}</span>
      </>
    )
  })()}
</button>

      {canEdit && (
      <div
        className="category-menu-wrapper"
        ref={
          openCategoryMenu === item.name
            ? categoryMenuRef
            : null
        }
      >
        <button
          className="category-more-button"
          title="Category options"
          onClick={(event) => {
            event.stopPropagation()

            setOpenCategoryMenu(
              openCategoryMenu === item.name
              ? null
  : item.name
            )
          }}
        >
          <MoreHorizontal size={17} strokeWidth={2} aria-hidden="true" />
        </button>

        {openCategoryMenu === item.name && (
  <div className="category-menu">
    <button
      onClick={() => renameCategory(item.name)}
    >
      Edit category
    </button>

    <div className="menu-divider" />

    <button
      className="delete-menu-item"
      onClick={() => deleteCategory(item.name)}
    >
      Delete
    </button>
  </div>
)}
      </div>
      )}
    </div>
  )
}

const iconOptions = icons

function App() {
  const sensors = useSensors(
  useSensor(PointerSensor, {
    activationConstraint: {
      distance: 5,
    },
  }),
)


  const [websites, setWebsites] = useState<Website[]>([])

  const [categories, setCategories] = useState<Category[]>([])
  const [libraryLoaded, setLibraryLoaded] = useState(false)
  const [canEdit, setCanEdit] = useState(hasGitHubToken)
  const [paletteOpen, setPaletteOpen] = useState(false)

  const categoryRows = (items: Category[]) =>
    items.map((item, index) => ({
      name: item.name,
      icon: item.icon,
      parent: item.parent,
      order: index,
    }))

  // Changes apply locally right away and are committed to GitHub in one
  // batch once editing has paused, instead of one commit per click.
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle')
  const pendingLibraryRef = useRef<{
    websites: Website[]
    categories: Category[]
  } | null>(null)
  const syncTimerRef = useRef<number | null>(null)
  const syncingRef = useRef(false)

  const flushSync = async () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current)
      syncTimerRef.current = null
    }

    // A running save reschedules itself when it finishes.
    if (syncingRef.current) return

    const pending = pendingLibraryRef.current
    if (!pending) return

    pendingLibraryRef.current = null
    syncingRef.current = true
    setSyncStatus('saving')

    try {
      await saveLibraryData(pending.websites, categoryRows(pending.categories))
      syncingRef.current = false

      if (pendingLibraryRef.current) {
        scheduleSync()
      } else {
        setSyncStatus('saved')
      }
    } catch (error) {
      console.error(error)
      syncingRef.current = false
      pendingLibraryRef.current ??= pending
      setSyncStatus('error')
    }
  }

  const scheduleSync = () => {
    setSyncStatus('pending')

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current)
    }

    syncTimerRef.current = window.setTimeout(() => {
      void flushSync()
    }, SYNC_DELAY_MS)
  }

  const commitLibrary = async (
    nextWebsites: Website[],
    nextCategories: Category[],
  ) => {
    try {
      await ensureEditingToken()
      setCanEdit(true)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'GitHub editing is not connected.')
      return false
    }

    setWebsites(nextWebsites)
    setCategories(nextCategories)
    pendingLibraryRef.current = {
      websites: nextWebsites,
      categories: nextCategories,
    }
    scheduleSync()
    return true
  }

  // Visitors get a read-only library; a token unlocks editing on this device.
  const unlockEditing = async () => {
    const token = window.prompt(
      'Paste a GitHub fine-grained personal access token for this repository.\n\nRequired permission: Repository contents — Read and write.\n\nThe token is stored only in this browser on this device.',
      '',
    )

    if (!token?.trim()) return

    try {
      setGitHubToken(token)
      await testGitHubConnection()
      setCanEdit(true)
    } catch (error) {
      console.error(error)
      clearGitHubToken()
      alert(error instanceof Error ? error.message : 'GitHub editing could not be unlocked.')
    }
  }

  const lockEditing = () => {
    if (pendingLibraryRef.current || syncingRef.current) {
      alert('Wait for your changes to finish saving before locking editing.')
      return
    }

    if (!window.confirm('Remove the GitHub editing token from this device? Your library on GitHub is not affected.')) {
      return
    }

    clearGitHubToken()
    setCanEdit(false)
    setOpenMenuId(null)
    setOpenCategoryMenu(null)
  }

  useEffect(() => {
    const warnAboutUnsavedChanges = (event: BeforeUnloadEvent) => {
      if (pendingLibraryRef.current || syncingRef.current) {
        event.preventDefault()
      }
    }

    window.addEventListener('beforeunload', warnAboutUnsavedChanges)
    return () =>
      window.removeEventListener('beforeunload', warnAboutUnsavedChanges)
  }, [])

  useEffect(() => {
    let cancelled = false

    const loadLibrary = async () => {
      try {
        const [websiteResult, categoryResult] = await Promise.all([
          supabase.from('websites').select('*').order('order'),
          supabase.from('categories').select('*').order('order'),
        ])

        if (websiteResult.error) throw websiteResult.error
        if (categoryResult.error) throw categoryResult.error
        if (cancelled) return

        const loadedWebsites = (websiteResult.data ?? []).map(
          (site, index) => ({
            id: Number(site.id),
            name: String(site.name ?? ''),
            url: String(site.url ?? ''),
            description: String(site.description ?? ''),
            category: String(site.category ?? 'Uncategorized'),
            tags: Array.isArray(site.tags) ? site.tags.map(String) : [],
            favorite: Boolean(site.favorite),
            order: Number(site.order ?? index),
          }),
        )

        const loadedCategories = (categoryResult.data ?? []).map(
          (item) => ({
            name: String(item.name ?? ''),
            icon: String(item.icon ?? 'Folder'),
            parent: typeof item.parent === 'string' ? item.parent : null,
          }),
        )

        setWebsites(loadedWebsites)
        setCategories(loadedCategories)
      } catch (error) {
        console.error('Could not load library from GitHub:', error)
        alert(
          'Could not load your LinkVault library from GitHub. Check the browser console for details.',
        )
      } finally {
        if (!cancelled) setLibraryLoaded(true)
      }
    }

    void loadLibrary()

    return () => {
      cancelled = true
    }
  }, [])

const importBackupRef =
  useRef<HTMLInputElement | null>(null)

  const [search, setSearch] = useState('')
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState('Home')
  const [searchScope, setSearchScope] = useState<'all' | 'category'>(() =>
    window.localStorage.getItem('website-library-search-scope') === 'category'
      ? 'category'
      : 'all',
  )
  const [sortMode, setSortMode] = useState<SortMode>(() => {
    const saved = window.localStorage.getItem('website-library-sort')
    return saved === 'added' || saved === 'manual' ? saved : 'name'
  })
  const mainScrollRef = useRef<HTMLElement | null>(null)
  const homeSearchRef = useRef<HTMLInputElement | null>(null)
  const homeSearchContainerRef = useRef<HTMLDivElement | null>(null)
  const [showHomeResults, setShowHomeResults] = useState(false)
  const [showBackToTop, setShowBackToTop] = useState(false)
  const [backgroundEffect, setBackgroundEffect] = useState<'galaxy' | 'waves'>(
    () =>
      window.localStorage.getItem('website-library-background') === 'waves'
        ? 'waves'
        : 'galaxy',
  )
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [openMenuId, setOpenMenuId] = useState<number | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [openCategoryMenu, setOpenCategoryMenu] = useState<string | null>(null)
const categoryMenuRef = useRef<HTMLDivElement | null>(null)
const [showCategoryModal, setShowCategoryModal] =
  useState(false)

const [
  editingCategoryName,
  setEditingCategoryName,
] = useState<string | null>(null)

const [
  categoryNameInput,
  setCategoryNameInput,
] = useState('')

const [
  categoryIconInput,
  setCategoryIconInput,
] = useState('Folder')
const [
  categoryParentInput,
  setCategoryParentInput,
] = useState<string | null>(null)
  const [iconSearch, setIconSearch] = useState('')
  const filteredIconEntries = Object.entries(iconOptions).filter(
  ([iconName]) =>
    iconName
      .toLowerCase()
      .includes(iconSearch.trim().toLowerCase()),
)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('Tools')
  const [tags, setTags] = useState('')
  const [autoSort, setAutoSort] = useState(true)
  // Page details fetched for the link being added.
  const [siteInfo, setSiteInfo] = useState<SiteInfo | null>(null)
  const [lookupState, setLookupState] = useState<LookupState>('idle')
  // Fields the user typed in themselves; auto-fill leaves those alone.
  const [editedFields, setEditedFields] = useState<AutoFields>(NO_EDITED_FIELDS)
  const lookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lookupControllerRef = useRef<AbortController | null>(null)
  const siteInfoCacheRef = useRef(new Map<string, SiteInfo | null>())

  const isAutoAdding = editingId === null && autoSort
  const libraryIndex = useMemo(() => buildLibraryIndex(websites), [websites])

  const markEdited = (field: keyof AutoFields) =>
    setEditedFields((current) =>
      current[field] ? current : { ...current, [field]: true },
    )

  // While auto-sorting, untouched fields show the suggested values.
  const shownName =
    isAutoAdding && !editedFields.name ? (siteInfo?.name ?? name) : name
  const shownDescription =
    isAutoAdding && !editedFields.description
      ? (siteInfo?.description ?? description)
      : description

  const automaticOrganization = useMemo(
    () =>
      isAutoAdding
        ? organizeWebsite(
            {
              url,
              name: shownName,
              description: shownDescription,
              info: siteInfo,
            },
            libraryIndex,
            categories,
          )
        : null,
    [isAutoAdding, url, shownName, shownDescription, siteInfo, libraryIndex, categories],
  )

  const shownCategory =
    automaticOrganization && !editedFields.category
      ? automaticOrganization.category
      : category
  const shownTags =
    automaticOrganization && !editedFields.tags
      ? automaticOrganization.tags.join(', ')
      : tags

  const lookupHostname = getWebsiteHostname(url)

  // "https://www.Site.com/page/" and "site.com/page" are the same link.
  const comparableUrl = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/[/#?]+$/, '')
  const duplicateSite =
    editingId === null && lookupHostname
      ? websites.find((site) => comparableUrl(site.url) === comparableUrl(url))
      : undefined

  const autoSortMessage = (() => {
    if (!lookupHostname || !automaticOrganization) {
      return 'Paste a link and the name, description, category and tags are filled in for you.'
    }
    if (lookupState === 'loading') return `Reading ${lookupHostname}…`

    const parts: string[] = []
    if (duplicateSite) {
      parts.push(`Already saved as ${duplicateSite.name} in ${duplicateSite.category}.`)
    }
    if (lookupState === 'failed') {
      parts.push("Couldn't read the page, so this is based on the link and your library.")
    }

    if (editedFields.category && category !== automaticOrganization.category) {
      parts.push(`Saving in ${category}, your pick (suggested: ${automaticOrganization.category}).`)
    } else if (automaticOrganization.category === 'Uncategorized') {
      parts.push('No confident match: it goes to Uncategorized unless you pick a category below.')
    } else {
      const guess = automaticOrganization.confidence === 'low' ? ' (best guess)' : ''
      const similar = automaticOrganization.similarSites.slice(0, 2)
      const like = similar.length > 0 ? `, like ${similar.join(' and ')}` : ''
      parts.push(
        `Sorted into ${automaticOrganization.category}${guess}${like}. Change anything below if needed.`,
      )
    }

    return parts.join(' ')
  })()

  const cancelLookup = () => {
    if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current)
    lookupControllerRef.current?.abort()
    lookupTimerRef.current = null
    lookupControllerRef.current = null
  }

  useEffect(() => cancelLookup, [])

  const lookUpSite = (value: string) => {
    cancelLookup()

    const key = value.trim()
    const hostname = getWebsiteHostname(key)

    if (!hostname || !hostname.includes('.')) {
      setSiteInfo(null)
      setLookupState('idle')
      return
    }

    const cache = siteInfoCacheRef.current
    if (cache.has(key)) {
      const cached = cache.get(key) ?? null
      setSiteInfo(cached)
      setLookupState(cached ? 'done' : 'failed')
      return
    }

    setSiteInfo(null)
    setLookupState('loading')

    // Wait until the user stops typing before fetching.
    lookupTimerRef.current = setTimeout(async () => {
      const controller = new AbortController()
      lookupControllerRef.current = controller

      const info = await fetchSiteInfo(key, controller.signal).catch(() => null)
      if (controller.signal.aborted) return

      cache.set(key, info)
      setSiteInfo(info)
      setLookupState(info ? 'done' : 'failed')
    }, 600)
  }

  const handleUrlChange = (value: string) => {
    setUrl(value)
    if (!isAutoAdding) return

    // A different link gets fresh category and tag suggestions; a name or
    // description typed before pasting is kept.
    if (getWebsiteHostname(value) !== getWebsiteHostname(url)) {
      setEditedFields((current) => ({ ...current, category: false, tags: false }))
    }
    lookUpSite(value)
  }

  const handleAutoSortChange = (enabled: boolean) => {
    setAutoSort(enabled)

    if (enabled) {
      setEditedFields(NO_EDITED_FIELDS)
      lookUpSite(url)
      return
    }

    // Keep the suggestions in the fields so they can be adjusted by hand.
    cancelLookup()
    setName(shownName)
    setDescription(shownDescription)
    setCategory(shownCategory)
    setTags(shownTags)
    setEditedFields({ name: true, description: true, category: true, tags: true })
    setLookupState('idle')
  }

  useEffect(() => {
  const handleOutsideClick = (event: MouseEvent) => {
    if (
      openMenuId !== null &&
      menuRef.current &&
      !menuRef.current.contains(event.target as Node)
    ) {
      setOpenMenuId(null)
    }
  }

  document.addEventListener('mousedown', handleOutsideClick)

  return () => {
    document.removeEventListener('mousedown', handleOutsideClick)
  }
}, [openMenuId])

useEffect(() => {
  const handleOutsideClick = (event: MouseEvent) => {
    if (
      openCategoryMenu !== null &&
      categoryMenuRef.current &&
      !categoryMenuRef.current.contains(event.target as Node)
    ) {
      setOpenCategoryMenu(null)
    }
  }

  document.addEventListener('mousedown', handleOutsideClick)

  return () => {
    document.removeEventListener('mousedown', handleOutsideClick)
  }
}, [openCategoryMenu])

const getCategoryAndChildren = (
  categoryName: string,
) => {
  const names = [categoryName]

  categories
    .filter(
      (item) =>
        item.parent === categoryName,
    )
    .forEach((item) => {
      names.push(item.name)
    })

  return names
}

  const knownTags = new Set(
    websites.flatMap((site) => site.tags.map((tag) => tag.toLowerCase())),
  )
  const parsedSearch = parseQuery(search, knownTags)
  const isGlobalSearch = search.trim().length > 0 && searchScope === 'all'
  const searchScores = new Map<number, number>()

  const selectedCategoryNames =
    selectedCategory === 'Home' ||
    selectedCategory === 'All' ||
    selectedCategory === 'Favorites'
      ? null
      : getCategoryAndChildren(selectedCategory)

  const filteredWebsites = websites.filter((site) => {
    const matchesCategory =
      isGlobalSearch ||
      selectedCategoryNames === null ||
      selectedCategoryNames.includes(site.category)

    const matchesFavorite =
      isGlobalSearch || selectedCategory !== 'Favorites' || site.favorite

    if (!matchesCategory || !matchesFavorite) return false

    const score = scoreWebsite(site, parsedSearch, categories)
    searchScores.set(site.id, score)
    return score > 0
  }).sort((a, b) => {
    // Typed words rank by relevance; filters alone keep the chosen sort.
    if (parsedSearch.words.length > 0) {
      const byScore = (searchScores.get(b.id) ?? 0) - (searchScores.get(a.id) ?? 0)
      if (byScore !== 0) return byScore
    }

    if (sortMode === 'name') return nameCollator.compare(a.name, b.name)
    // Ids are creation timestamps, so a higher id is a newer link.
    if (sortMode === 'added') return b.id - a.id
    return a.order - b.order
  })

const usedTags = Array.from(
  new Set(
    websites.flatMap((site) => site.tags),
  ),
).sort()

// Suggestions follow what the user types, not the auto-filled tags.
const typedTags = automaticOrganization && !editedFields.tags ? '' : tags
const currentTagInput =
  typedTags.split(',').pop()?.trim().toLowerCase() ?? ''

const tagSuggestions = usedTags
  .filter((tag) => {
    if (!currentTagInput) return false

    const alreadySelected = typedTags
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .includes(tag.toLowerCase())

    return (
      !alreadySelected &&
      tag.toLowerCase().startsWith(currentTagInput)
    )
  })
  .slice(0, 6)

  const selectTagSuggestion = (suggestedTag: string) => {
  const parts = shownTags.split(',')

  parts[parts.length - 1] = suggestedTag

  const newTags =
    parts
      .map((item) => item.trim())
      .filter(Boolean)
      .join(', ') + ', '

  setTags(newTags)
  markEdited('tags')
}

const createCategory = () => {
  setEditingCategoryName(null)
  setCategoryNameInput('')
  setCategoryIconInput('Folder')
  setCategoryParentInput(null)
  setIconSearch('')
  setShowCategoryModal(true)
}

const renameCategory = (
  oldName: string,
) => {
  const existing =
    categories.find(
      (item) =>
        item.name === oldName,
    )

  if (!existing) return

  setEditingCategoryName(oldName)
  setCategoryNameInput(
    existing.name,
  )
  setCategoryIconInput(
    existing.icon,
  )
  setCategoryParentInput(
  existing.parent ?? null,
)
  setIconSearch('')
  setOpenCategoryMenu(null)
  setShowCategoryModal(true)
}

const saveCategory = async () => {
  const cleanName = categoryNameInput.trim()

  if (!cleanName) {
    alert('Please enter a category name.')
    return
  }

  const alreadyExists = categories.some(
    (item) =>
      item.name.toLowerCase() === cleanName.toLowerCase() &&
      item.name !== editingCategoryName,
  )

  if (alreadyExists) {
    alert('That category already exists.')
    return
  }

  let nextCategories: Category[]
  let nextWebsites = websites

  if (editingCategoryName) {
    nextCategories = categories.map((item) => {
      if (item.name === editingCategoryName) {
        return {
          name: cleanName,
          icon: categoryIconInput,
          parent: categoryParentInput,
        }
      }

      if (item.parent === editingCategoryName) {
        return { ...item, parent: cleanName }
      }

      return item
    })

    nextWebsites = websites.map((site) =>
      site.category === editingCategoryName
        ? { ...site, category: cleanName }
        : site,
    )
  } else {
    nextCategories = [
      ...categories,
      {
        name: cleanName,
        icon: categoryIconInput,
        parent: categoryParentInput,
      },
    ]
  }

  if (!(await commitLibrary(nextWebsites, nextCategories))) return

  if (selectedCategory === editingCategoryName) {
    setSelectedCategory(cleanName)
  }

  setShowCategoryModal(false)
  setEditingCategoryName(null)
  setCategoryNameInput('')
  setCategoryIconInput('Folder')
  setCategoryParentInput(null)
}

const deleteCategory = async (categoryName: string) => {
  const websitesInCategory = websites.filter(
    (site) => site.category === categoryName,
  )

  if (websitesInCategory.length > 0) {
    const shouldDelete = window.confirm(
      `"${categoryName}" contains ${websitesInCategory.length} website(s).\n\nDeleting the category will move them to "Uncategorized".`,
    )

    if (!shouldDelete) return
  } else {
    const shouldDelete = window.confirm(
      `Delete the "${categoryName}" category?`,
    )

    if (!shouldDelete) return
  }

  let nextWebsites = websites
  let nextCategories = categories
    .filter((item) => item.name !== categoryName)
    .map((item) =>
      item.parent === categoryName ? { ...item, parent: null } : item,
    )

  if (websitesInCategory.length > 0) {
    nextWebsites = websites.map((site) =>
      site.category === categoryName
        ? { ...site, category: 'Uncategorized' }
        : site,
    )

    if (!nextCategories.some((item) => item.name === 'Uncategorized')) {
      nextCategories = [
        ...nextCategories,
        { name: 'Uncategorized', icon: 'Folder', parent: null },
      ]
    }
  }

  if (!(await commitLibrary(nextWebsites, nextCategories))) return

  if (selectedCategory === categoryName) {
    setSelectedCategory(
      websitesInCategory.length > 0 ? 'Uncategorized' : 'All',
    )
  }

  setOpenCategoryMenu(null)
}

const getBackupData = (): BackupData<
  Website,
  Category
> => ({
  version: 1,
  createdAt: new Date().toISOString(),
  websites,
  categories,
})

const handleExportBackup = () => {
  downloadBackup(getBackupData())
}

const handleImportBackup = async (
  event: ChangeEvent<HTMLInputElement>,
) => {
  const file = event.target.files?.[0]

  if (!file) return

  try {
    const text = await file.text()
    const backup = JSON.parse(text)

    if (
      !backup ||
      backup.version !== 1 ||
      !Array.isArray(backup.websites) ||
      !Array.isArray(backup.categories)
    ) {
      alert('This is not a valid Powerful backup.')
      return
    }

    const restoredWebsites: Website[] =
      backup.websites.map(
        (site: Website, index: number) => ({
          ...site,
          tags: site.tags ?? [],
          favorite: site.favorite ?? false,
          order: site.order ?? index,
        }),
      )

   const restoredCategories: Category[] =
  backup.categories
    .map((item: unknown) => {
      if (typeof item === 'string') {
        return {
  name: item,
  icon: 'Folder',
  parent: null,
}
      }

      if (
        typeof item === 'object' &&
        item !== null &&
        'name' in item
      ) {
        const category = item as {
  name: unknown
  icon?: unknown
  parent?: unknown
}

        if (typeof category.name !== 'string') {
          return null
        }

        return {
  name: category.name,
  icon:
    typeof category.icon === 'string'
      ? category.icon
      : 'Folder',
  parent:
    typeof category.parent === 'string'
      ? category.parent
      : null,
}
      }

      return null
    })
.filter(
  (item: Category | null): item is Category =>
    item !== null,
)

    const shouldRestore =
      window.confirm(
        `Restore backup from ${file.name}?\n\nThis will replace your current library.`,
      )

    if (!shouldRestore) return

    if (!(await commitLibrary(restoredWebsites, restoredCategories))) return

    setSelectedCategory('All')
  } catch (error) {
    console.error(error)

    alert(
      'The backup could not be imported.',
    )
  } finally {
    event.target.value = ''
  }
}

  const resetForm = () => {
    setName('')
    setUrl('')
    setDescription('')
    setCategory(
  categories[0]?.name ?? '',
)
    setTags('')
    setAutoSort(true)
    setEditingId(null)
    cancelLookup()
    setSiteInfo(null)
    setLookupState('idle')
    setEditedFields(NO_EDITED_FIELDS)
  }

  const openAddModal = () => {
    resetForm()
    setShowModal(true)
  }

  const openEditModal = (site: Website) => {
    setEditingId(site.id)
    setName(site.name)
    setUrl(site.url)
    setDescription(site.description)
    setCategory(site.category)
    setTags(site.tags.join(', '))
    setShowModal(true)
  }

  const closeModal = () => {
    setShowModal(false)
    resetForm()
  }

  const normalizeUrl = (value: string) => {
    const trimmed = value.trim()

    if (
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://')
    ) {
      return trimmed
    }

    return `https://${trimmed}`
  }

  const saveWebsite = async () => {
    if (!url.trim()) {
      alert('Please enter a website URL.')
      return
    }

    const normalizedUrl = normalizeUrl(url)

    try {
      new URL(normalizedUrl)
    } catch {
      alert('Please enter a valid website URL.')
      return
    }

    // Without a name from the page, fall back to the domain ("photopea.com" -> "Photopea").
    const hostname = getWebsiteHostname(url) ?? ''
    const cleanName =
      shownName.trim() || (isAutoAdding ? nameFromTitle('', hostname) : '')

    if (!cleanName) {
      alert('Please enter a website name.')
      return
    }

    const cleanCategory = shownCategory.trim()

    if (!cleanCategory) {
      alert('Please enter a category.')
      return
    }

    const cleanDescription = shownDescription.trim()
    const parsedTags = Array.from(
      new Set(
        shownTags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    )
    const categoryExists = categories.some(
      (item) => item.name.toLowerCase() === cleanCategory.toLowerCase(),
    )

    const nextCategories = categoryExists
      ? categories
      : [
          ...categories,
          { name: cleanCategory, icon: 'Folder', parent: null },
        ]

    let nextWebsites: Website[]

    if (editingId !== null) {
      nextWebsites = websites.map((site) =>
        site.id === editingId
          ? {
              ...site,
              name: cleanName,
              url: normalizedUrl,
              description: cleanDescription,
              category: cleanCategory,
              tags: parsedTags,
            }
          : site,
      )
    } else {
      const newWebsite: Website = {
        id: Date.now(),
        name: cleanName,
        url: normalizedUrl,
        description: cleanDescription,
        category: cleanCategory,
        tags: parsedTags,
        favorite: false,
        order: websites.length,
      }

      nextWebsites = [...websites, newWebsite]
    }

    if (await commitLibrary(nextWebsites, nextCategories)) {
      closeModal()
    }
  }

const handleDragEnd = async (event: DragEndEvent) => {
  const { active, over } = event

  if (!over || active.id === over.id) return

  const sorted = [...websites].sort((a, b) => a.order - b.order)
  const oldIndex = sorted.findIndex((site) => site.id === active.id)
  const newIndex = sorted.findIndex((site) => site.id === over.id)

  if (oldIndex === -1 || newIndex === -1) return

  const nextWebsites = arrayMove(sorted, oldIndex, newIndex).map(
    (site, index) => ({ ...site, order: index }),
  )

  await commitLibrary(nextWebsites, categories)
}

const toggleFavorite = async (id: number) => {
  const nextWebsites = websites.map((site) =>
    site.id === id ? { ...site, favorite: !site.favorite } : site,
  )

  await commitLibrary(nextWebsites, categories)
}

const deleteWebsite = async (id: number) => {
  const site = websites.find((website) => website.id === id)

  if (!site) return

  const shouldDelete = window.confirm(
    `Delete "${site.name}" from your library?`,
  )

  if (!shouldDelete) return

  const nextWebsites = websites
    .filter((website) => website.id !== id)
    .sort((a, b) => a.order - b.order)
    .map((website, index) => ({ ...website, order: index }))

  await commitLibrary(nextWebsites, categories)
}

const rootCategories = categories
  .filter((item) => item.parent === null)
  .sort((a, b) => nameCollator.compare(a.name, b.name))

const getChildCategories = (
  parentName: string,
) =>
  categories.filter(
    (item) =>
      item.parent === parentName,
  )

const selectedCategoryItem = categories.find(
  (item) => item.name === selectedCategory,
)

const activeRootCategory = selectedCategoryItem
  ? selectedCategoryItem.parent ?? selectedCategoryItem.name
  : null

const activeSubcategories = activeRootCategory
  ? getChildCategories(activeRootCategory)
  : []

const selectCategory = (categoryName: string) => {
  setSelectedCategory(categoryName)
  setSearch('')
  setShowHomeResults(false)
  setMobileNavigationOpen(false)
}

const showTag = (tag: string) => {
  setSelectedCategory('All')
  setSearchScope('all')
  setSearch(tagQuery(tag))
  setShowHomeResults(false)
  setMobileNavigationOpen(false)
  mainScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' })
}

const homeResults = search.trim()
  ? websites
      .map((site) => ({ site, score: scoreWebsite(site, parsedSearch, categories) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map(({ site }) => site)
  : []
const favoriteSites = [...websites]
  .filter((site) => site.favorite)
  .sort((a, b) => a.order - b.order)
  .slice(0, 8)
const homeCategories = rootCategories
  .map((item) => ({
    ...item,
    count: websites.filter((site) =>
      getCategoryAndChildren(item.name).includes(site.category),
    ).length,
  }))
  .filter((item) => item.count > 0)
  .slice(0, 8)

useEffect(() => {
  // Ctrl/Cmd+K opens the search palette from anywhere; "/" does too
  // unless you are typing in a field.
  const openPalette = (event: KeyboardEvent) => {
    const isShortcut =
      event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey
    const isSlash =
      event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey

    if (!isShortcut && !isSlash) return

    const target = event.target as HTMLElement
    if (
      isSlash &&
      target.closest('input, textarea, select, [contenteditable="true"]')
    ) {
      return
    }

    event.preventDefault()
    setShowHomeResults(false)
    setPaletteOpen(true)
  }
  window.addEventListener('keydown', openPalette)
  return () => window.removeEventListener('keydown', openPalette)
}, [])

useEffect(() => {
  const closeResults = (event: PointerEvent) => {
    if (!homeSearchContainerRef.current?.contains(event.target as Node)) {
      setShowHomeResults(false)
    }
  }
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      setShowHomeResults(false)
      homeSearchRef.current?.blur()
    }
  }
  document.addEventListener('pointerdown', closeResults)
  document.addEventListener('keydown', closeOnEscape)
  return () => {
    document.removeEventListener('pointerdown', closeResults)
    document.removeEventListener('keydown', closeOnEscape)
  }
}, [])

useEffect(() => {
  mainScrollRef.current?.scrollTo({
    top: 0,
    behavior: 'auto',
  })
}, [selectedCategory])

useEffect(() => {
  window.localStorage.setItem(
    'website-library-background',
    backgroundEffect,
  )
}, [backgroundEffect])

useEffect(() => {
  window.localStorage.setItem('website-library-search-scope', searchScope)
}, [searchScope])

useEffect(() => {
  window.localStorage.setItem('website-library-sort', sortMode)
}, [sortMode])

  
if (!libraryLoaded) {
  return <div className="app"><div className="app-background" /></div>
}

return (
  <div className="app">
    <div className="app-background">
  {backgroundEffect === 'galaxy' ? (
    <Galaxy
      mouseRepulsion={false}
      mouseInteraction
      density={0.8}
      glowIntensity={0.2}
      saturation={0.2}
      hueShift={140}
      twinkleIntensity={0.3}
      rotationSpeed={0.1}
      repulsionStrength={0}
      autoCenterRepulsion={0}
      starSpeed={1.3}
      speed={0.2}
    />
  ) : (
  <GradientWaves
    horizonColor="#2731ff"
    waveColor="#6268a5"
    crestColor="#FFFFFF"
    speed={0.7}
    amplitude={2.5}
    waveScale={0.6}
    waveRatio={1.1}
    swell={20.5}
    turbulence={20}
    tilt={1.11}
    zoom={0.65}
    height={6.4}
    fogDepth={16}
    detail="medium"
    brightness={1}
    opacity={1}
    mouseInteraction={true}
    parallaxStrength={12}
    grain
    grainIntensity={0.05}
  />
  )}
</div>

    <aside className={mobileNavigationOpen ? 'sidebar mobile-open' : 'sidebar'}>
      <div className="sidebar-header">
        <div className="logo">
  <ShinyText
    text="⚡ LINKVAULT"
    speed={9.5}
    className="brand-text"
  />
</div>

        <button
          className="mobile-menu-button"
          type="button"
          aria-expanded={mobileNavigationOpen}
          aria-controls="sidebar-navigation"
          onClick={() => setMobileNavigationOpen((isOpen) => !isOpen)}
        >
          <span className="mobile-menu-icon" aria-hidden="true" />
          <span>{mobileNavigationOpen ? 'Close' : 'Browse'}</span>
        </button>
      </div>

      <div className="sidebar-content" id="sidebar-navigation">

        <nav className="nav">
          <button
            className={selectedCategory === 'Home' ? 'active' : ''}
            onClick={() => selectCategory('Home')}
          >
            Home
          </button>
          <button
            className={selectedCategory === 'All' ? 'active' : ''}
            onClick={() => selectCategory('All')}
          >
            Library
          </button>

          <button
            className={
              selectedCategory === 'Favorites' ? 'active' : ''
            }
            onClick={() => selectCategory('Favorites')}
          >
            Favorites
          </button>
        </nav>

        <div className="sidebar-section">
  <div className="sidebar-section-heading">
    <p>Categories</p>

    {canEdit && (
    <div className="category-heading-actions">
      <button
        className="category-heading-button add-category-button"
        type="button"
        onClick={createCategory}
        title="Add category"
        aria-label="Add category"
      >
        <Plus size={17} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
    )}
  </div>

  <div className="category-list">
    {rootCategories.map((item) => (
      <div
        className="category-group"
        key={item.name}
      >
        <CategoryRow
          item={item}
          selectedCategory={activeRootCategory ?? selectedCategory}
          setSelectedCategory={selectCategory}
          openCategoryMenu={openCategoryMenu}
          setOpenCategoryMenu={setOpenCategoryMenu}
          renameCategory={renameCategory}
          deleteCategory={deleteCategory}
          categoryMenuRef={categoryMenuRef}
          canEdit={canEdit}
        />
      </div>
    ))}
  </div>
</div>


<div className="backup-section">
  <p className="backup-heading">
    Backup
  </p>

  <button
    className="backup-button"
    onClick={handleExportBackup}
  >
    Export Backup
  </button>

  {canEdit && (
  <button
    className="backup-button"
    onClick={() =>
      importBackupRef.current?.click()
    }
  >
    Import Backup
  </button>
  )}

  <input
    ref={importBackupRef}
    className="backup-file-input"
    type="file"
    accept=".json,application/json"
    onChange={handleImportBackup}
  />
</div>

<div className="background-section">
  <p className="backup-heading">Background</p>
  <div className="background-options" role="group" aria-label="Background effect">
    <button
      className={backgroundEffect === 'galaxy' ? 'active' : ''}
      onClick={() => setBackgroundEffect('galaxy')}
    >
      Galaxy
    </button>
    <button
      className={backgroundEffect === 'waves' ? 'active' : ''}
      onClick={() => setBackgroundEffect('waves')}
    >
      Waves
    </button>
  </div>
</div>

<div className={canEdit ? 'editing-section unlocked' : 'editing-section'}>
  <p className="backup-heading">Editing</p>
  <p className="editing-status">
    <span className="editing-status-dot" aria-hidden="true" />
    {canEdit ? 'Unlocked on this device' : 'Read-only'}
  </p>

  {canEdit ? (
    <button className="backup-button" onClick={lockEditing}>
      <Lock size={14} aria-hidden="true" />
      Lock editing on this device
    </button>
  ) : (
    <button className="backup-button" onClick={() => void unlockEditing()}>
      <Unlock size={14} aria-hidden="true" />
      Unlock editing
    </button>
  )}
</div>

      </div>
    </aside>

      <main
        className="main"
        ref={mainScrollRef}
        onScroll={(event) =>
          setShowBackToTop(event.currentTarget.scrollTop > 260)
        }
      >
        <header className="topbar">
          {selectedCategory !== 'Home' && (
          <BorderGlow
            className="search-glow"
            borderRadius={10}
            glowRadius={22}
            glowIntensity={0.65}
            fillOpacity={0.16}
            fullStrengthOnHover
            continuousGlow
          >
            <div className="search-field">
              <input
                type="search"
                placeholder="Search… try #tag, in:category, is:fav"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <select
                className="search-scope"
                value={searchScope}
                onChange={(event) =>
                  setSearchScope(event.target.value as 'all' | 'category')
                }
                aria-label="Search scope"
                title="Choose where to search"
              >
                <option value="all">All library</option>
                <option value="category">
                  {selectedCategory === 'All'
                    ? 'Current view'
                    : `In ${selectedCategory}`}
                </option>
              </select>
            </div>
          </BorderGlow>
          )}

          {syncStatus !== 'idle' && (
            <div
              className={`sync-status ${syncStatus}`}
              role="status"
              aria-live="polite"
            >
              <span className="sync-status-dot" aria-hidden="true" />
              {syncStatus === 'pending' && 'Unsaved changes'}
              {syncStatus === 'saving' && 'Saving to GitHub…'}
              {syncStatus === 'saved' && 'Saved'}
              {syncStatus === 'error' && (
                <>
                  Sync failed
                  <button type="button" onClick={() => void flushSync()}>
                    Retry
                  </button>
                </>
              )}
            </div>
          )}

          {canEdit && (
          <button
            className="add-button"
            onClick={openAddModal}
          >
            + Add Website
          </button>
          )}
        </header>

        {selectedCategory === 'Home' ? (
          <section className="home-page" aria-label="LinkVault home">
            <div className="home-hero">
              <span className="home-eyebrow">YOUR SPACE ON THE WEB</span>
              <h1>Everything you need,<br /><span>one search away.</span></h1>
              <p>Search your saved sites, jump to a favorite, or explore your collections.</p>
              <div className="home-search-container" ref={homeSearchContainerRef}>
              <div className="home-search">
                <Search size={21} aria-hidden="true" />
                <input
                  ref={homeSearchRef}
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setShowHomeResults(true)
                  }}
                  onFocus={() => setShowHomeResults(true)}
                  placeholder="Search your links..."
                  aria-label="Search saved websites"
                  autoComplete="off"
                />
                {search.trim() && (
                  <button type="button" onClick={() => { setSearchScope('all'); setSelectedCategory('All') }}>
                    All results <ArrowRight size={17} />
                  </button>
                )}
              </div>
              {search.trim() && showHomeResults && (
                <div className="home-results" aria-live="polite">
                  {homeResults.length ? homeResults.map((site) => (
                    <a key={site.id} href={site.url} className="home-result">
                      <img src={`https://www.google.com/s2/favicons?domain=${site.url}&sz=64`} alt="" />
                      <span><strong>{site.name}</strong><small>{getWebsiteHostname(site.url) ?? site.category}</small></span>
                      <ExternalLink size={16} aria-hidden="true" />
                    </a>
                  )) : <p className="home-no-results">No saved links found. Try another search.</p>}
                  <a className="home-web-search" href={`https://www.google.com/search?q=${encodeURIComponent(search.trim())}`}>
                    Search the web for “{search.trim()}” <ExternalLink size={15} />
                  </a>
                </div>
              )}
              </div>
              <div className="home-search-hint">{websites.length} saved links · Press <kbd>/</kbd> or <kbd>Ctrl</kbd> <kbd>K</kbd> to search anywhere</div>
            </div>
            <div className="home-sections">
              <section className="home-section">
                <div className="home-section-title"><div><span>01 / QUICK ACCESS</span><h2>Favorites</h2></div><button onClick={() => selectCategory('Favorites')}>View all <ArrowRight size={16} /></button></div>
                {favoriteSites.length ? (
                  <div className="home-favorites">
                    {favoriteSites.map((site) => (
                      <a key={site.id} href={site.url} target="_blank" rel="noopener noreferrer" className="home-favorite">
                        <img src={`https://www.google.com/s2/favicons?domain=${site.url}&sz=64`} alt="" />
                        <strong>{site.name}</strong><small>{getWebsiteHostname(site.url)}</small>
                      </a>
                    ))}
                  </div>
                ) : <div className="home-placeholder">Star a link in your library to keep it here. <button onClick={() => selectCategory('All')}>Browse library <ArrowRight size={15} /></button></div>}
              </section>
              <section className="home-section">
                <div className="home-section-title"><div><span>02 / EXPLORE</span><h2>Collections</h2></div><button onClick={() => selectCategory('All')}>Full library <ArrowRight size={16} /></button></div>
                <div className="home-collections">
                  {homeCategories.map((item) => (
                    <button key={item.name} onClick={() => selectCategory(item.name)}><Folder size={19} /><span>{item.name}</span><small>{item.count}</small><ArrowRight size={16} /></button>
                  ))}
                </div>
              </section>
            </div>
          </section>
        ) : <section className="content">
          <div className="content-heading">
            <div>
              <h1>
                {search.trim() && searchScope === 'all'
                  ? 'Search Results'
                  : selectedCategory === 'Favorites'
                  ? 'Favorites'
                  : selectedCategory === 'All'
                    ? 'All Websites'
                    : selectedCategory}
              </h1>

              <p>{filteredWebsites.length} websites</p>
            </div>

            <div className="content-heading-actions">
            <select
              className="sort-select"
              value={sortMode}
              onChange={(event) => setSortMode(event.target.value as SortMode)}
              aria-label="Sort websites"
              title="Sort websites"
            >
              <option value="name">Name (A–Z)</option>
              <option value="added">Recently added</option>
              <option value="manual">Manual order</option>
            </select>

            {canEdit && selectedCategoryItem?.parent && (
              <div
                className="selected-category-menu-wrapper"
                ref={openCategoryMenu === selectedCategory ? categoryMenuRef : null}
              >
                <button
                  className="selected-category-menu-button"
                  type="button"
                  title="Subcategory options"
                  aria-label={`Options for ${selectedCategory}`}
                  onClick={() =>
                    setOpenCategoryMenu(
                      openCategoryMenu === selectedCategory ? null : selectedCategory,
                    )
                  }
                >
                  <MoreHorizontal size={18} strokeWidth={2} aria-hidden="true" />
                </button>

                {openCategoryMenu === selectedCategory && (
                  <div className="category-menu selected-category-menu">
                    <button onClick={() => renameCategory(selectedCategory)}>
                      Edit category
                    </button>
                    <div className="menu-divider" />
                    <button
                      className="delete-menu-item"
                      onClick={() => deleteCategory(selectedCategory)}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            )}
            </div>
          </div>

          {activeRootCategory &&
            activeSubcategories.length > 0 &&
            !(search.trim() && searchScope === 'all') && (
              <nav
                className="subcategory-chips"
                aria-label={`${activeRootCategory} subcategories`}
              >
                <button
                  className={selectedCategory === activeRootCategory ? 'subcategory-chip active' : 'subcategory-chip'}
                  type="button"
                  onClick={() => selectCategory(activeRootCategory)}
                >
                  All
                </button>

                {activeSubcategories.map((item) => (
                  <button
                    className={selectedCategory === item.name ? 'subcategory-chip active' : 'subcategory-chip'}
                    type="button"
                    key={item.name}
                    onClick={() => selectCategory(item.name)}
                  >
                    {item.name}
                  </button>
                ))}
              </nav>
            )}

          <DndContext
  sensors={sensors}
  collisionDetection={closestCenter}
  onDragEnd={handleDragEnd}
>
  <SortableContext
    items={filteredWebsites.map((site) => site.id)}
    strategy={rectSortingStrategy}
  >
    <div className="website-grid">
      {filteredWebsites.map((site) => (
        <SortableWebsiteCard
          key={site.id}
          site={site}
          openMenuId={openMenuId}
          setOpenMenuId={setOpenMenuId}
          toggleFavorite={toggleFavorite}
          openEditModal={openEditModal}
          deleteWebsite={deleteWebsite}
          menuRef={menuRef}
          animateGlow={
            selectedCategory === 'Favorites' &&
            !(search.trim() && searchScope === 'all')
          }
          draggable={canEdit && sortMode === 'manual'}
          canEdit={canEdit}
          onTagClick={showTag}
          onCategoryClick={selectCategory}
        />
      ))}
    </div>
  </SortableContext>
</DndContext>
          {filteredWebsites.length === 0 && (
            <div className="empty-state">
              <h2>No websites found</h2>
              <p>
                {search.trim() && searchScope === 'all'
                  ? 'Try another search or switch to the current category scope.'
                  : 'Try another search or add a website to this category.'}
              </p>
            </div>
          )}
        </section>}

        <button
          className={showBackToTop ? 'back-to-top visible' : 'back-to-top'}
          onClick={() =>
            mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
          }
          aria-label="Back to top"
          title="Back to top"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 19V5M6 11l6-6 6 6" />
          </svg>
        </button>
      </main>

      {paletteOpen && (
        <CommandPalette
          websites={websites}
          categories={categories}
          onClose={() => setPaletteOpen(false)}
          onSelectCategory={selectCategory}
        />
      )}

      {showModal && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal()
            }
          }}
        >
          <div className="modal">
            <h2>
              {editingId !== null
                ? 'Edit Website'
                : 'Add Website'}
            </h2>

            <label>
              URL
              <input
                value={url}
                onChange={(event) =>
                  handleUrlChange(event.target.value)
                }
                placeholder={isAutoAdding ? 'Paste a link, e.g. photopea.com' : 'github.com'}
                autoFocus={editingId === null}
              />
            </label>

            {editingId === null && (
              <label className="auto-sort-field">
                <span className="auto-sort-toggle">
                  <span>Fill in and sort automatically</span>

                  <span className="toggle-switch">
                    <input
                      type="checkbox"
                      checked={autoSort}
                      onChange={(event) => handleAutoSortChange(event.target.checked)}
                      aria-label="Fill in and sort automatically"
                    />
                    <span className="toggle-slider" aria-hidden="true" />
                  </span>
                </span>

                {autoSort && (
                  <span
                    className={`field-hint auto-sort-result${lookupState === 'loading' ? ' is-loading' : ''}`}
                    aria-live="polite"
                  >
                    {autoSortMessage}
                  </span>
                )}
              </label>
            )}

            <label>
              Name
              <input
                value={shownName}
                onChange={(event) => {
                  setName(event.target.value)
                  markEdited('name')
                }}
                placeholder={isAutoAdding ? 'Filled in from the page' : 'GitHub'}
                autoFocus={editingId !== null}
              />
            </label>

            <label>
              Description
              <textarea
                value={shownDescription}
                onChange={(event) => {
                  setDescription(event.target.value)
                  markEdited('description')
                }}
                placeholder={isAutoAdding ? 'Filled in from the page' : 'What is this website useful for?'}
              />
            </label>

            <label>
  Category

  <select
    value={shownCategory}
    onChange={(event) => {
      setCategory(event.target.value)
      markEdited('category')
    }}
  >
  {!categories.some((item) => item.name === 'Uncategorized') && (
    <option value="Uncategorized">Uncategorized</option>
  )}
  {rootCategories.map((item) => (
  <Fragment key={item.name}>
    <option value={item.name}>
      {item.name}
    </option>

    {getChildCategories(item.name).map(
      (child) => (
        <option
          value={child.name}
          key={child.name}
        >
          {'↳ '}{child.name}
        </option>
      ),
    )}
  </Fragment>
))}
  </select>
</label>

            <label className="tags-field">
  Tags

  <div className="tag-input-wrapper">
    <input
      value={shownTags}
      onChange={(event) => {
        setTags(event.target.value)
        markEdited('tags')
      }}
      placeholder="bmw, parts, reference"
      autoComplete="off"
    />

    {tagSuggestions.length > 0 && (
  <div className="tag-suggestions">
    {tagSuggestions.map((tag) => (
      <button
        type="button"
        key={tag}
        onMouseDown={(event) => {
          event.preventDefault()
          selectTagSuggestion(tag)
        }}
      >
        #{tag}
      </button>
    ))}
  </div>
)}
  </div>

  <span className="field-hint">
    Separate tags with commas.
  </span>
</label>

            <div className="modal-actions">
              <button onClick={closeModal}>
                Cancel
              </button>

              <button
                className="primary"
                onClick={saveWebsite}
                // Saving mid-lookup would store the link without its details.
                disabled={isAutoAdding && lookupState === 'loading'}
              >
                {editingId !== null
                  ? 'Save Changes'
                  : isAutoAdding && lookupState === 'loading'
                    ? 'Reading page…'
                    : 'Add Website'}
              </button>
            </div>
          </div>
        </div>
      )}

          {showCategoryModal && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowCategoryModal(false)
            }
          }}
        >
          <div className="modal category-modal">
            <h2>
              {editingCategoryName
                ? 'Edit Category'
                : 'Create Category'}
            </h2>

            <label>
              Name

              <input
                value={categoryNameInput}
                onChange={(event) =>
                  setCategoryNameInput(event.target.value)
                }
                placeholder="Gaming"
                autoFocus
              />
            </label>
<label>
  Parent Category

  <select
    value={categoryParentInput ?? ''}
    onChange={(event) =>
      setCategoryParentInput(
        event.target.value || null,
      )
    }
  >
    <option value="">
      None — Top Level
    </option>

    {categories
      .filter(
        (item) =>
          item.parent === null &&
          item.name !== editingCategoryName,
      )
      .map((item) => (
        <option
          key={item.name}
          value={item.name}
        >
          {item.name}
        </option>
      ))}
  </select>

  <span className="field-hint">
    Select a parent to make this a sub-category.
  </span>
</label>
            <div className="category-icon-section">
  <span className="category-icon-label">
    Icon
  </span>

  <input
    className="icon-search-input"
    type="text"
    value={iconSearch}
    onChange={(event) =>
      setIconSearch(event.target.value)
    }
    placeholder="Search icons..."
    autoComplete="off"
  />

<div className="icon-picker">
  {filteredIconEntries.map(
    ([iconName, Icon]) => (
      <button
        type="button"
        key={iconName}
        title={iconName}
        className={
          categoryIconInput === iconName
            ? 'icon-picker-button selected'
            : 'icon-picker-button'
        }
        onClick={() =>
          setCategoryIconInput(iconName)
        }
      >
        <Icon
          size={20}
          strokeWidth={1.8}
        />
      </button>
    ),
  )}

  {filteredIconEntries.length === 0 && (
    <div className="icon-search-empty">
      No icons found
    </div>
  )}
</div>

</div>

<div className="modal-actions">
              <button
                onClick={() =>
                  setShowCategoryModal(false)
                }
              >
                Cancel
              </button>

              <button
                className="primary"
                onClick={saveCategory}
              >
                {editingCategoryName
                  ? 'Save Changes'
                  : 'Create Category'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default App

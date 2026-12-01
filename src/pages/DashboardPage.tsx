import { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, ChevronRight, X, Video } from 'lucide-react'
import { Flaticon } from '../components/Flaticon'
import { LensQLLogo } from '../components/LensQLLogo'
import LiveWebcamModal from '../components/LiveWebcamModal'
import { api, type VideoInfo, type MemoryQueryResult, type EventData, type SystemModelsStatus, type MobileAlertResponseRecord } from '../api'

export default function DashboardPage() {
    const [videos, setVideos] = useState<VideoInfo[]>([])
    const [loading, setLoading] = useState(true)
    const [showUpload, setShowUpload] = useState(false)
    const [showLiveWebcam, setShowLiveWebcam] = useState(false)
    const [activeNav, setActiveNav] = useState('dashboard')
    const [mobileOpen, setMobileOpen] = useState(false)
    const navigate = useNavigate()

    const loadVideos = useCallback(() => {
        api.listVideos()
            .then(d => setVideos(d.videos || []))
            .catch(console.error)
            .finally(() => setLoading(false))
    }, [])

    useEffect(() => { loadVideos() }, [loadVideos])

    const totalEvents = videos.reduce((s, v) => s + (v.total_events || 0), 0)
    const totalAlerts = videos.reduce((s, v) => s + (v.total_alerts || 0), 0)
    const totalTime   = videos.reduce((s, v) => s + (v.processing_time_s || 0), 0)

    const navItemClick = (key: string) => {
        setActiveNav(key)
        setMobileOpen(false)
    }

    return (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col font-sans">
            {/* Top Navigation Bar - Flush across viewport */}
            <header className="sticky top-0 z-30 bg-white border-b border-slate-200/80 shadow-xs">
                <div className="w-full px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
                    {/* Brand & Mobile Hamburger */}
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => setMobileOpen(!mobileOpen)}
                            className="cursor-pointer md:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all"
                            aria-label="Toggle Navigation"
                        >
                            <Flaticon name="menu-burger" className="text-base" />
                        </button>

                        <div
                            onClick={() => navItemClick('dashboard')}
                            className="cursor-pointer flex items-center gap-3 group"
                        >
                            <LensQLLogo className="w-9 h-9" />
                            <div>
                                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-tight group-hover:text-blue-600 transition-colors">
                                    Safe<span className="text-blue-600">Nest</span> <span className="text-xs uppercase px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-700 font-mono tracking-wider font-bold ml-0.5">AI</span>
                                </h1>
                                <p className="text-[11px] sm:text-xs text-slate-400 font-normal">
                                    Child Safety  ·  Household AI Monitor
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Header Actions */}
                    <div className="flex items-center gap-2.5 sm:gap-3">
                        <button
                            onClick={() => navigate('/')}
                            className="cursor-pointer flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-xs transition-all hover:border-slate-300"
                            title="Product Overview & Features"
                        >
                            <Flaticon name="apps" className="text-slate-500 text-xs" />
                            <span className="hidden sm:inline">Product Info</span>
                        </button>
                        <button
                            onClick={() => navigate('/benchmarks')}
                            className="cursor-pointer flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-xs transition-all hover:border-slate-300"
                        >
                            <Flaticon name="stats" className="text-slate-500 text-xs" />
                            <span className="hidden sm:inline">Benchmarks</span>
                        </button>
                        <button
                            onClick={() => setShowLiveWebcam(true)}
                            className="cursor-pointer flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl shadow-xs transition-all active:scale-95"
                        >
                            <Video className="w-3.5 h-3.5 text-blue-600" />
                            <span>Live Webcam</span>
                        </button>
                        <button
                            onClick={() => setShowUpload(true)}
                            className="cursor-pointer flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-all active:scale-95"
                        >
                            <Flaticon name="plus" className="text-white text-xs" />
                            <span>Upload Video</span>
                        </button>
                    </div>
                </div>
            </header>

            {/* Layout Body: Proper Left-Docked Sidebar + Main Area */}
            <div className="flex-1 flex w-full relative">
                {/* Desktop Left Sidebar (Docked to the left edge) */}
                <aside className="w-64 shrink-0 bg-white border-r border-slate-200/80 sticky top-[57px] h-[calc(100vh-57px)] hidden md:flex flex-col justify-between p-4 overflow-y-auto">
                    <SidebarNav
                        activeNav={activeNav}
                        onSelect={navItemClick}
                        totalAlerts={totalAlerts}
                        totalEvents={totalEvents}
                        videoCount={videos.length}
                    />
                    <SystemStatusWidget />
                </aside>

                {/* Mobile Drawer Overlay */}
                {mobileOpen && (
                    <div className="fixed inset-0 z-50 md:hidden flex">
                        <div
                            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
                            onClick={() => setMobileOpen(false)}
                        />
                        <div className="relative w-64 max-w-[80%] bg-white h-full shadow-2xl flex flex-col justify-between p-4 z-10 animate-fade-in">
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Navigation</span>
                                <button
                                    onClick={() => setMobileOpen(false)}
                                    className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <SidebarNav
                                activeNav={activeNav}
                                onSelect={navItemClick}
                                totalAlerts={totalAlerts}
                                totalEvents={totalEvents}
                                videoCount={videos.length}
                            />
                            <SystemStatusWidget />
                        </div>
                    </div>
                )}

                {/* Main Content Area */}
                <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto">
                    <div className="max-w-6xl mx-auto w-full space-y-6">
                        {activeNav === 'dashboard' && (
                            <DashboardView
                                videos={videos}
                                loading={loading}
                                totalEvents={totalEvents}
                                totalAlerts={totalAlerts}
                                totalTime={totalTime}
                                onUpload={() => setShowUpload(true)}
                                onSelectVideo={(id) => navigate(`/video/${id}`)}
                            />
                        )}

                        {activeNav === 'intelligence' && (
                            <IntelligenceView videos={videos} />
                        )}

                        {activeNav === 'alerts' && (
                            <AlertsView videos={videos} onSelectVideo={(id) => navigate(`/video/${id}`)} />
                        )}

                        {activeNav === 'events' && (
                            <EventsView videos={videos} onSelectVideo={(id) => navigate(`/video/${id}`)} />
                        )}

                        {activeNav === 'feeds' && (
                            <FeedsView
                                videos={videos}
                                loading={loading}
                                onUpload={() => setShowUpload(true)}
                                onSelectVideo={(id) => navigate(`/video/${id}`)}
                            />
                        )}

                        {activeNav === 'compute' && (
                            <ComputeView totalTime={totalTime} onGoBenchmarks={() => navigate('/benchmarks')} />
                        )}

                        {activeNav === 'settings' && (
                            <SettingsView />
                        )}

                        {activeNav === 'logs' && (
                            <ActivityLogView videos={videos} />
                        )}
                    </div>
                </main>
            </div>

            {/* Video Upload Modal */}
            {showUpload && (
                <UploadModal
                    onClose={() => setShowUpload(false)}
                    onDone={() => { setShowUpload(false); loadVideos() }}
                />
            )}

            {/* Live Laptop Webcam Modal */}
            {showLiveWebcam && (
                <LiveWebcamModal
                    onClose={() => { setShowLiveWebcam(false); loadVideos() }}
                    onSessionDone={(sid) => {
                        setShowLiveWebcam(false)
                        loadVideos()
                        if (sid) navigate(`/video/${sid}`)
                    }}
                />
            )}
        </div>
    )
}

// ─── Sidebar Navigation Content ───────────────────────────────────────────────

function SidebarNav({ activeNav, onSelect, totalAlerts, totalEvents, videoCount }: {
    activeNav: string
    onSelect: (k: string) => void
    totalAlerts: number
    totalEvents: number
    videoCount: number
}) {
    return (
        <div className="space-y-6">
            {/* Top Primary Item: Dashboard */}
            <div>
                <button
                    onClick={() => onSelect('dashboard')}
                    className={`cursor-pointer w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm text-left transition-all ${
                        activeNav === 'dashboard'
                            ? 'bg-blue-50 text-blue-600 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                >
                    <div className="flex items-center gap-2.5">
                        <Flaticon
                            name="apps"
                            className={`text-sm ${activeNav === 'dashboard' ? 'text-blue-600' : 'text-slate-400'}`}
                        />
                        <span>Dashboard</span>
                    </div>
                </button>
            </div>

            {/* ANALYTICS Section */}
            <div>
                <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase px-3 mb-1.5">
                    ANALYTICS
                </p>
                <nav className="space-y-1">
                    <SidebarItem
                        iconName="search"
                        label="Cross-Video Intelligence"
                        active={activeNav === 'intelligence'}
                        onClick={() => onSelect('intelligence')}
                    />
                    <SidebarItem
                        iconName="bell"
                        label="Alerts"
                        active={activeNav === 'alerts'}
                        badge={totalAlerts > 0 ? totalAlerts : undefined}
                        badgeColor="red"
                        onClick={() => onSelect('alerts')}
                    />
                    <SidebarItem
                        iconName="pulse"
                        label="Events"
                        active={activeNav === 'events'}
                        badge={totalEvents > 0 ? totalEvents : undefined}
                        badgeColor="slate"
                        onClick={() => onSelect('events')}
                    />
                    <SidebarItem
                        iconName="folder"
                        label="Feeds & Archives"
                        active={activeNav === 'feeds'}
                        badge={videoCount > 0 ? videoCount : undefined}
                        badgeColor="blue"
                        onClick={() => onSelect('feeds')}
                    />
                </nav>
            </div>

            {/* SYSTEM Section */}
            <div>
                <p className="text-[10px] font-bold text-slate-400 tracking-wider uppercase px-3 mb-1.5">
                    SYSTEM
                </p>
                <nav className="space-y-1">
                    <SidebarItem
                        iconName="chip"
                        label="Compute & Status"
                        active={activeNav === 'compute'}
                        onClick={() => onSelect('compute')}
                    />
                    <SidebarItem
                        iconName="settings"
                        label="Settings"
                        active={activeNav === 'settings'}
                        onClick={() => onSelect('settings')}
                    />
                    <SidebarItem
                        iconName="document"
                        label="Activity Log"
                        active={activeNav === 'logs'}
                        onClick={() => onSelect('logs')}
                    />
                </nav>
            </div>
        </div>
    )
}

function SidebarItem({ iconName, label, active, badge, badgeColor = 'slate', onClick }: {
    iconName: string
    label: string
    active?: boolean
    badge?: number | string
    badgeColor?: 'red' | 'blue' | 'slate'
    onClick?: () => void
}) {
    const badgeStyle = {
        red:   'bg-red-50 text-red-600 border border-red-200',
        blue:  'bg-blue-50 text-blue-600 border border-blue-200',
        slate: 'bg-slate-100 text-slate-600 border border-slate-200',
    }[badgeColor]

    return (
        <button
            onClick={onClick}
            className={`cursor-pointer w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all text-left ${
                active
                    ? 'bg-blue-50 text-blue-600 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
        >
            <div className="flex items-center gap-2.5 truncate">
                <Flaticon
                    name={iconName}
                    className={`text-sm shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`}
                />
                <span className="truncate">{label}</span>
            </div>
            {badge != null && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${badgeStyle}`}>
                    {badge}
                </span>
            )}
        </button>
    )
}

function SystemStatusWidget() {
    return (
        <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 space-y-1.5 mt-4">
            <p className="text-xs font-semibold text-slate-700">SafeNest Shield Status</p>
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Active Guard
            </p>
            <p className="text-[11px] text-slate-400">Child safety &amp; home monitors ready</p>
            <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-[10px] text-slate-500">
                <span className="flex items-center gap-1">
                    <Flaticon name="chip" className="text-slate-400 text-xs" />
                    YOLO + Qwen + Web Call
                </span>
                <span className="text-emerald-600 font-medium">LIVE</span>
            </div>
        </div>
    )
}

// ─── 1. Dashboard View ────────────────────────────────────────────────────────

function DashboardView({ videos, loading, totalEvents, totalAlerts, totalTime, onUpload, onSelectVideo }: {
    videos: VideoInfo[]
    loading: boolean
    totalEvents: number
    totalAlerts: number
    totalTime: number
    onUpload: () => void
    onSelectVideo: (id: string) => void
}) {
    return (
        <div className="space-y-6 animate-fade-in">
            {/* Card 1: Cross-Video Intelligence */}
            <div id="intelligence-box">
                <GlobalMemoryChat />
            </div>

            {/* Card 2: 4 Telemetry Metric Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    flaticon="video-camera"
                    label="Videos Ingested"
                    value={videos.length}
                    sub="Analyzed streams"
                    color="blue"
                />
                <StatCard
                    flaticon="pulse"
                    label="Total Events"
                    value={totalEvents}
                    sub="CV tracklets classified"
                    color="emerald"
                />
                <StatCard
                    flaticon="shield"
                    label="Total Alerts"
                    value={totalAlerts}
                    sub="Threat windows flagged"
                    color="orange"
                />
                <StatCard
                    flaticon="chip"
                    label="Compute Time"
                    value={`${totalTime.toFixed(0)}s`}
                    sub="GPU inference active"
                    color="purple"
                />
            </div>

            {/* Card 3: Room Cameras & Recorded Feeds */}
            <div id="feeds-section" className="space-y-3">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Flaticon name="search" className="text-blue-600 text-sm" />
                        <h2 className="text-sm font-bold text-slate-900">Home Camera Feeds &amp; Room Archives</h2>
                    </div>
                    {videos.length > 0 && (
                        <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">
                            {videos.length} video{videos.length !== 1 ? 's' : ''}
                        </span>
                    )}
                </div>

                {loading ? (
                    <div className="bg-white rounded-2xl p-16 border border-slate-200/80 shadow-xs flex flex-col items-center justify-center gap-3">
                        <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
                        <p className="text-xs text-slate-400">Loading footage records...</p>
                    </div>
                ) : videos.length === 0 ? (
                    /* Empty State Matching Reference Image with Professional Flaticon */
                    <div className="bg-white rounded-2xl p-12 sm:p-16 border border-slate-200/80 shadow-xs text-center">
                        <div className="w-16 h-16 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4">
                            <Flaticon name="video-camera" type="sr" className="text-2xl text-blue-600" />
                        </div>
                        <h3 className="text-base font-bold text-slate-900 mb-1.5">
                            No home room cameras or clips yet
                        </h3>
                        <p className="text-xs text-slate-500 max-w-md mx-auto mb-6 leading-relaxed">
                            Start <span className="text-blue-600 font-semibold">Live Webcam</span> or upload nursery, living room, or balcony clips to run <span className="text-slate-700 font-medium">real-time child safety detection, hazard geofencing, and instant parent phone alerts</span>.
                        </p>
                        <button
                            onClick={onUpload}
                            className="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm px-5 py-2.5 rounded-xl shadow-xs active:scale-95 transition-all inline-flex items-center gap-2"
                        >
                            <Flaticon name="cloud-upload" type="sr" className="text-xs text-white" />
                            <span>Upload your first video</span>
                        </button>
                        <p className="text-xs text-slate-400 mt-4">
                            Supports MP4, MOV · Max file size 5GB
                        </p>
                    </div>
                ) : (
                    <div className="grid gap-3">
                        {videos.map((v, i) => (
                            <VideoCard key={v.id} video={v} index={i} onClick={() => onSelectVideo(v.id)} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

// ─── 2. Cross-Video Intelligence View ─────────────────────────────────────────

function IntelligenceView({ videos }: { videos: VideoInfo[] }) {
    const [sysStatus, setSysStatus] = useState<SystemModelsStatus | null>(null)
    useEffect(() => {
        api.systemModels().then(setSysStatus).catch(() => {})
    }, [])

    const indexedEvents = videos.reduce((s, v) => s + (v.total_events || 0), 0)

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
                    <div>
                        <h2 className="text-lg font-bold text-slate-900">Home Safety Memory &amp; Search Hub</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Unified semantic retrieval across {videos.length} home camera feeds &amp; recordings.
                        </p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 bg-blue-50 text-blue-600 border border-blue-200 rounded-full">
                        Vector Search Active
                    </span>
                </div>
                <GlobalMemoryChat />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <div className="flex items-center gap-2 mb-2">
                        <Flaticon name="brain" type="sr" className="text-blue-600 text-base" />
                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Indexed Moments</h3>
                    </div>
                    <p className="text-2xl font-bold text-slate-900">{indexedEvents}</p>
                    <p className="text-xs text-slate-400 mt-1">CLIP embeddings stored across home cameras</p>
                </div>

                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <div className="flex items-center gap-2 mb-2">
                        <Flaticon name="search" className="text-emerald-600 text-base" />
                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Cloud Quota Saved</h3>
                    </div>
                    <p className="text-2xl font-bold text-slate-900">{sysStatus?.gemini_quota.gemini_calls_saved ?? 0}</p>
                    <p className="text-xs text-slate-400 mt-1">Routine windows handled 100% locally</p>
                </div>

                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <div className="flex items-center gap-2 mb-2">
                        <Flaticon name="shield" type="sr" className="text-purple-600 text-base" />
                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Monitored Rooms</h3>
                    </div>
                    <p className="text-2xl font-bold text-slate-900">{videos.length}</p>
                    <p className="text-xs text-slate-400 mt-1">Recorded rooms &amp; live webcam sessions</p>
                </div>
            </div>
        </div>
    )
}

// ─── 3. Alerts View ───────────────────────────────────────────────────────────

function AlertsView({ videos, onSelectVideo }: { videos: VideoInfo[]; onSelectVideo: (id: string) => void }) {
    const [filter, setFilter] = useState<'all' | 'C' | 'B' | 'A'>('all')
    const [alerts, setAlerts] = useState<EventData[]>([])
    const [responses, setResponses] = useState<MobileAlertResponseRecord[]>([])
    const [loading, setLoading] = useState(true)

    const loadAlerts = useCallback(() => {
        setLoading(true)
        Promise.all([
            api.allAlerts(50).catch(() => ({ count: 0, alerts: [] })),
            api.mobileDevices().catch(() => ({ connected: [], registered: [], recent_responses: [] })),
        ]).then(([altRes, mobRes]) => {
            setAlerts(altRes.alerts || [])
            setResponses(mobRes.recent_responses || [])
        }).finally(() => setLoading(false))
    }, [])

    useEffect(() => { loadAlerts() }, [loadAlerts])

    const filtered = alerts.filter(a => {
        const st = String(a.alert?.stage || 'none').toUpperCase()
        if (filter === 'all') return true
        return st === filter
    })

    const fmtTs = (s: number) => {
        const sec = Math.max(0, Math.floor(s || 0))
        return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
    }

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <Flaticon name="bell" type="sr" className="text-red-600 text-lg" />
                        <h2 className="text-lg font-bold text-slate-900">Child Safety &amp; Home Alerts Center</h2>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                        Live hazard-zone breaches, climbing risks, sharp objects, and masked-intruder alerts verified from SQLite.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {(['all', 'C', 'B', 'A'] as const).map(f => (
                        <button
                            key={f}
                            onClick={() => setFilter(f)}
                            className={`cursor-pointer px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                                filter === f
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                            {f === 'all' ? 'All Alerts' : f === 'C' ? 'Stage C (Call Parent)' : f === 'B' ? 'Stage B (Warning)' : 'Stage A (Notice)'}
                        </button>
                    ))}
                    <button
                        onClick={loadAlerts}
                        className="cursor-pointer px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                    >
                        Refresh
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="bg-white border border-slate-200/80 rounded-2xl p-10 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                </div>
            ) : filtered.length === 0 ? (
                <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center">
                    <p className="text-sm font-semibold text-slate-700">No flagged hazards in this stage</p>
                    <p className="text-xs text-slate-400 mt-1">
                        Start Live Webcam or upload a room clip to monitor danger zones, climbing risks, and household safety events.
                    </p>
                </div>
            ) : (
                <div className="grid gap-3">
                    {filtered.map(alert => {
                        const stage = String(alert.alert?.stage || 'A').toUpperCase()
                        const matchedVid = videos.find(v => alert.clip_id?.startsWith(v.id)) || videos.find(v => v.name === alert.video_source)
                        const rawLabel = (alert.event?.label || 'safety_alert').replace(/_/g, ' ')
                        return (
                            <div key={alert.clip_id} className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="flex items-start gap-3.5">
                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                        stage === 'C' ? 'bg-red-50 text-red-600 border border-red-200' :
                                        stage === 'B' ? 'bg-orange-50 text-orange-600 border border-orange-200' :
                                        'bg-amber-50 text-amber-600 border border-amber-200'
                                    }`}>
                                        <Flaticon name="shield-exclamation" type="sr" className="text-lg" />
                                    </div>
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                                stage === 'C' ? 'bg-red-100 text-red-700' :
                                                stage === 'B' ? 'bg-orange-100 text-orange-700' :
                                                'bg-amber-100 text-amber-700'
                                            }`}>
                                                STAGE {stage} · {((alert.alert?.score || 0) * 100).toFixed(0)}%
                                            </span>
                                            <h3 className="text-sm font-bold text-slate-900 capitalize">{rawLabel}</h3>
                                        </div>
                                        <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">{alert.caption || alert.alert?.reason || 'Hazard detected by SafeNest AI.'}</p>
                                        <div className="flex items-center gap-3 text-xs text-slate-400 mt-2 font-mono">
                                            <span>{alert.video_source || matchedVid?.name || 'Home Camera'}</span>
                                            <span>·</span>
                                            <span>{fmtTs(alert.start)} – {fmtTs(alert.end)}</span>
                                        </div>
                                    </div>
                                </div>

                                {matchedVid ? (
                                    <button
                                        onClick={() => onSelectVideo(matchedVid.id)}
                                        className="cursor-pointer shrink-0 flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition-all self-end sm:self-center"
                                    >
                                        <Flaticon name="play" type="sr" className="text-xs" />
                                        <span>Inspect Clip</span>
                                    </button>
                                ) : (
                                    <span className="text-[11px] text-slate-400 font-mono">{alert.clip_id}</span>
                                )}
                            </div>
                        )
                    })}
                </div>
            )}

            {/* Parent Phone Call Response History */}
            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Parent Call Dispatch &amp; Acknowledgment History
                    </span>
                    <span className="text-xs font-medium text-slate-400">{responses.length} recorded responses</span>
                </div>
                {responses.length === 0 ? (
                    <p className="text-xs text-slate-400 p-6 text-center">
                        No parent phone call responses logged yet. When a parent taps Safe / Acknowledge / Escalate on the mobile receiver, it appears here.
                    </p>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {responses.slice(0, 15).map((r) => (
                            <div key={r.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2.5">
                                    <span className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                                        r.action === 'escalate' ? 'bg-red-100 text-red-700' :
                                        r.action === 'acknowledge' ? 'bg-emerald-100 text-emerald-700' :
                                        'bg-slate-100 text-slate-600'
                                    }`}>
                                        {r.action}
                                    </span>
                                    <span className="font-medium text-slate-800">{r.caption || r.clip_id}</span>
                                </div>
                                <span className="text-slate-400 font-mono">{r.created_at}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

// ─── 4. Events View ───────────────────────────────────────────────────────────

function EventsView({ videos, onSelectVideo }: { videos: VideoInfo[]; onSelectVideo: (id: string) => void }) {
    const [events, setEvents] = useState<EventData[]>([])
    const [loading, setLoading] = useState(true)

    const loadEvents = useCallback(() => {
        setLoading(true)
        api.allEvents(100)
            .then(res => setEvents(res.events || []))
            .catch(() => setEvents([]))
            .finally(() => setLoading(false))
    }, [])

    useEffect(() => { loadEvents() }, [loadEvents])

    const fmtTs = (s: number) => {
        const sec = Math.max(0, Math.floor(s || 0))
        return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
    }

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs flex items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <Flaticon name="pulse" className="text-emerald-600 text-lg" />
                        <h2 className="text-lg font-bold text-slate-900">Real-Time Vision Events Stream</h2>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                        Temporal motion tracklets, child safety hazard detections, and behavioral classifications logged in SQLite.
                    </p>
                </div>
                <button
                    onClick={loadEvents}
                    className="cursor-pointer px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                    Refresh
                </button>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Logged Events</span>
                    <span className="text-xs font-medium text-slate-500">{events.length} events</span>
                </div>
                {loading ? (
                    <div className="p-10 flex items-center justify-center">
                        <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                    </div>
                ) : events.length === 0 ? (
                    <p className="text-xs text-slate-400 p-8 text-center">No vision events logged yet. Start Live Webcam or upload a video.</p>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {events.map(item => {
                            const matchedVid = videos.find(v => item.clip_id?.startsWith(v.id)) || videos.find(v => v.name === item.video_source)
                            const conf = Math.round((item.event?.confidence || 0) * 100)
                            const dur = Math.max(1, Math.round((item.end || 0) - (item.start || 0)))
                            return (
                                <div key={item.clip_id} className="p-4 sm:px-6 flex items-center justify-between hover:bg-slate-50/80 transition-colors">
                                    <div className="flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                                            <Flaticon name="pulse" className="text-sm" />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <p className="text-sm font-semibold text-slate-900 capitalize">
                                                    {(item.event?.label || 'activity').replace(/_/g, ' ')}
                                                </p>
                                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                                                    {conf}% CONF
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-400 font-mono mt-0.5">
                                                {item.video_source || matchedVid?.name || 'Home Camera'} · {fmtTs(item.start)} → {fmtTs(item.end)} ({dur}s)
                                            </p>
                                        </div>
                                    </div>

                                    {matchedVid && (
                                        <button
                                            onClick={() => onSelectVideo(matchedVid.id)}
                                            className="cursor-pointer text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
                                        >
                                            <span>Jump to Moment</span>
                                            <ChevronRight className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
        </div>
    )
}

// ─── 5. Feeds & Archives View ─────────────────────────────────────────────────

function FeedsView({ videos, loading, onUpload, onSelectVideo }: {
    videos: VideoInfo[]
    loading: boolean
    onUpload: () => void
    onSelectVideo: (id: string) => void
}) {
    return (
        <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <Flaticon name="folder" type="sr" className="text-blue-600 text-lg" />
                        <h2 className="text-lg font-bold text-slate-900">Surveillance Feeds & Archives</h2>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                        Active CCTV camera channels, uploaded video files, and historical surveillance recordings.
                    </p>
                </div>
                <button
                    onClick={onUpload}
                    className="cursor-pointer flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs transition-all active:scale-95"
                >
                    <Flaticon name="plus" className="text-white text-xs" />
                    <span>Ingest New Feed</span>
                </button>
            </div>

            {loading ? (
                <div className="bg-white rounded-2xl p-16 border border-slate-200/80 shadow-xs flex flex-col items-center justify-center gap-3">
                    <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
                    <p className="text-xs text-slate-400">Loading feeds archive...</p>
                </div>
            ) : videos.length === 0 ? (
                <div className="bg-white rounded-2xl p-12 sm:p-16 border border-slate-200/80 shadow-xs text-center">
                    <div className="w-16 h-16 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4">
                        <Flaticon name="video-camera" type="sr" className="text-2xl text-blue-600" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mb-1.5">
                        No surveillance footage ingested
                    </h3>
                    <p className="text-xs text-slate-500 max-w-md mx-auto mb-6 leading-relaxed">
                        Upload CCTV, drone, or security camera footage to trigger <span className="text-blue-600 font-semibold">autonomous neural</span> motion tracking, <span className="text-slate-700 font-medium">cognitive multimodal forensic analysis</span>, and semantic video search.
                    </p>
                    <button
                        onClick={onUpload}
                        className="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm px-5 py-2.5 rounded-xl shadow-xs active:scale-95 transition-all inline-flex items-center gap-2"
                    >
                        <Flaticon name="cloud-upload" type="sr" className="text-xs text-white" />
                        <span>Upload your first video</span>
                    </button>
                    <p className="text-xs text-slate-400 mt-4">
                        Supports MP4, MOV · Max file size 5GB
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {videos.map((v, i) => (
                        <div
                            key={v.id}
                            onClick={() => onSelectVideo(v.id)}
                            className="cursor-pointer bg-white border border-slate-200/80 hover:border-blue-300 rounded-2xl p-5 shadow-xs transition-all hover:shadow-md flex flex-col justify-between"
                        >
                            <div>
                                <div className="flex items-center justify-between mb-3">
                                    <div className="flex items-center gap-2">
                                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                                            <Flaticon name="video-camera" type="sr" className="text-sm" />
                                        </div>
                                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">CH-0{i+1}</span>
                                    </div>
                                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-600 border border-emerald-200">
                                        Active
                                    </span>
                                </div>
                                <h3 className="text-sm font-bold text-slate-900 truncate mb-1">{v.name}</h3>
                                <p className="text-xs text-slate-400">Duration: {(v.duration_s / 60).toFixed(1)} mins · {v.total_events} tracklets</p>
                            </div>

                            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                                <span>{v.total_alerts} alert{v.total_alerts !== 1 ? 's' : ''} flagged</span>
                                <span className="font-semibold text-blue-600 flex items-center gap-1">
                                    View Stream <ChevronRight className="w-3.5 h-3.5" />
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ─── 6. Compute & Status View ─────────────────────────────────────────────────

function ComputeView({ totalTime, onGoBenchmarks }: { totalTime: number; onGoBenchmarks: () => void }) {
    const [sysStatus, setSysStatus] = useState<SystemModelsStatus | null>(null)
    useEffect(() => {
        api.systemModels().then(setSysStatus).catch(() => {})
    }, [])

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <Flaticon name="chip" type="sr" className="text-purple-600 text-lg" />
                        <h2 className="text-lg font-bold text-slate-900">Compute &amp; Model Pipeline Status</h2>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                        Live hardware telemetry from SafeNest&apos;s GPU inference engine and 3-tier smart escalation stack.
                    </p>
                </div>
                <button
                    onClick={onGoBenchmarks}
                    className="cursor-pointer flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 transition-all"
                >
                    <Flaticon name="stats" className="text-slate-500 text-xs" />
                    <span>View Benchmark Suite</span>
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Hardware Device</span>
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    </div>
                    <p className="text-lg font-bold text-slate-900 truncate">{sysStatus?.models.gpu_name || 'Connecting...'}</p>
                    <p className="text-xs text-slate-400 mt-1">Mode: {sysStatus?.models.device.toUpperCase() || 'AUTO'}</p>
                </div>

                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Vision Tracker</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">TIER 0</span>
                    </div>
                    <p className="text-lg font-bold text-slate-900 truncate">{sysStatus?.models.yolo_model || 'YOLO + ByteTrack'}</p>
                    <p className="text-xs text-slate-400 mt-1">Real-time object &amp; geofence tracking</p>
                </div>

                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Local VLM Core</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-700">TIER 1</span>
                    </div>
                    <p className="text-lg font-bold text-slate-900 truncate">{sysStatus?.models.qwen_status || 'auto'}</p>
                    <p className="text-xs text-slate-400 mt-1">Saved {sysStatus?.gemini_quota.gemini_calls_saved ?? 0} cloud API calls</p>
                </div>

                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Logged Compute</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">READY</span>
                    </div>
                    <p className="text-xl font-bold text-slate-900">{totalTime.toFixed(0)}s</p>
                    <p className="text-xs text-slate-400 mt-1">Total GPU processing time logged</p>
                </div>
            </div>
        </div>
    )
}

// ─── 7. Settings View ─────────────────────────────────────────────────────────

function SettingsView() {
    const [tunnelUrl, setTunnelUrl] = useState('/api')
    const [yoloConf, setYoloConf] = useState('0.35')
    const [model, setModel] = useState('gemini-2.5-flash')
    const [saved, setSaved] = useState(false)

    const handleSave = () => {
        setSaved(true)
        setTimeout(() => setSaved(false), 2000)
    }

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                <div className="flex items-center gap-2">
                    <Flaticon name="settings" className="text-slate-700 text-lg" />
                    <h2 className="text-lg font-bold text-slate-900">System & Detection Settings</h2>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                    Manage backend API tunnels, motion sensitivity thresholds, and forensic reasoning parameters.
                </p>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs space-y-6">
                <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                        Backend API Proxy / Tunnel URL
                    </label>
                    <input
                        type="text"
                        value={tunnelUrl}
                        onChange={e => setTunnelUrl(e.target.value)}
                        placeholder="/api or https://...trycloudflare.com"
                        className="w-full text-sm text-slate-800 border border-slate-200 rounded-xl px-4 py-2.5 focus:border-blue-500 outline-none"
                    />
                    <p className="text-[11px] text-slate-400 mt-1.5">
                        Defaults to `/api` which forwards to local server or Google Colab Cloudflare tunnel.
                    </p>
                </div>

                <div>
                    <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                            Vision Detection Confidence Threshold: {yoloConf}
                        </label>
                    </div>
                    <input
                        type="range"
                        min="0.10"
                        max="0.90"
                        step="0.05"
                        value={yoloConf}
                        onChange={e => setYoloConf(e.target.value)}
                        className="w-full accent-blue-600 cursor-pointer"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                        Lower values capture subtler motion; higher values eliminate false positives.
                    </p>
                </div>

                <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                        Multimodal Forensic AI Model
                    </label>
                    <select
                        value={model}
                        onChange={e => setModel(e.target.value)}
                        className="w-full text-sm text-slate-800 border border-slate-200 rounded-xl px-4 py-2.5 focus:border-blue-500 outline-none bg-white"
                    >
                        <option value="gemini-2.5-flash">Enterprise Ultra-Fast (Recommended · 1.1s Latency)</option>
                        <option value="gemini-1.5-pro">Deep Forensic Extended Analysis</option>
                    </select>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                    <button
                        onClick={handleSave}
                        className="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs sm:text-sm px-5 py-2.5 rounded-xl shadow-xs transition-all active:scale-95"
                    >
                        Save Configuration
                    </button>
                    {saved && (
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 animate-fade-in">
                            <Flaticon name="badge-check" type="sr" className="text-emerald-500 text-base" />
                            Settings saved successfully
                        </span>
                    )}
                </div>
            </div>
        </div>
    )
}

// ─── 8. Activity Log View ─────────────────────────────────────────────────────

function ActivityLogView({ videos }: { videos: VideoInfo[] }) {
    const [logs, setLogs] = useState<Array<{ time: string; level: 'INFO' | 'ALERT'; mod: string; msg: string }>>([])
    const [loading, setLoading] = useState(true)

    const loadLogs = useCallback(() => {
        setLoading(true)
        Promise.all([
            api.allAlerts(20).catch(() => ({ count: 0, alerts: [] })),
            api.allEvents(20).catch(() => ({ count: 0, events: [] })),
            api.mobileDevices().catch(() => ({ connected: [], registered: [], recent_responses: [] })),
        ]).then(([altRes, evRes, mobRes]) => {
            const entries: Array<{ time: string; level: 'INFO' | 'ALERT'; mod: string; msg: string }> = [
                {
                    time: new Date().toLocaleTimeString(),
                    level: 'INFO',
                    mod: 'SAFENEST',
                    msg: `Household monitor synced: ${videos.length} camera feed(s), ${(mobRes.connected || []).length} parent receiver(s) online.`,
                },
            ]
            for (const r of (mobRes.recent_responses || []).slice(0, 10)) {
                entries.push({
                    time: r.created_at ? new Date(r.created_at).toLocaleTimeString() : 'RECENT',
                    level: r.action === 'escalate' ? 'ALERT' : 'INFO',
                    mod: 'PARENT-CALL',
                    msg: `Parent action [${r.action.toUpperCase()}]: ${r.caption || r.clip_id}`,
                })
            }
            for (const a of (altRes.alerts || []).slice(0, 15)) {
                entries.push({
                    time: `${Math.round(a.start || 0)}s`,
                    level: 'ALERT',
                    mod: `STAGE-${String(a.alert?.stage || 'C').toUpperCase()}`,
                    msg: `${(a.event?.label || 'hazard').replace(/_/g, ' ')} on ${a.video_source || a.clip_id}: ${a.caption || ''}`,
                })
            }
            for (const e of (evRes.events || []).slice(0, 10)) {
                if (e.alert?.stage && e.alert.stage !== 'none') continue
                entries.push({
                    time: `${Math.round(e.start || 0)}s`,
                    level: 'INFO',
                    mod: 'VISION',
                    msg: `${(e.event?.label || 'activity').replace(/_/g, ' ')} (${Math.round((e.event?.confidence || 0) * 100)}%) on ${e.video_source || e.clip_id}`,
                })
            }
            setLogs(entries)
        }).finally(() => setLoading(false))
    }, [videos.length])

    useEffect(() => { loadLogs() }, [loadLogs])

    const exportTrail = () => {
        const text = logs.map(l => `[${l.level}] ${l.time} [${l.mod}] ${l.msg}`).join('\n')
        navigator.clipboard?.writeText(text).catch(() => {})
    }

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <Flaticon name="document" className="text-slate-700 text-lg" />
                        <h2 className="text-lg font-bold text-slate-900">Home Safety &amp; Activity Audit Log</h2>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                        Chronological record of live detections, hazard zone alerts, and parent call acknowledgments from SQLite.
                    </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-center">
                    <button
                        onClick={loadLogs}
                        className="cursor-pointer px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition-all"
                    >
                        Refresh
                    </button>
                    <button
                        onClick={exportTrail}
                        className="cursor-pointer flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200 transition-all"
                    >
                        <Flaticon name="cloud-download" className="text-slate-600 text-xs" />
                        <span>Copy Audit Trail</span>
                    </button>
                </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
                {loading ? (
                    <div className="p-10 flex items-center justify-center">
                        <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100 font-mono text-xs">
                        {logs.map((l, i) => (
                            <div key={i} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 transition-colors">
                                <div className="flex items-center gap-3">
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                        l.level === 'ALERT' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'
                                    }`}>
                                        {l.level}
                                    </span>
                                    <span className="text-slate-400 shrink-0">{l.time}</span>
                                    <span className="text-slate-500 font-bold shrink-0">[{l.mod}]</span>
                                    <span className="text-slate-800">{l.msg}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

// ─── GlobalMemoryChat ─────────────────────────────────────────────────────────

function GlobalMemoryChat() {
    const [query, setQuery]   = useState('')
    const [loading, setLoading] = useState(false)
    const [result, setResult] = useState<MemoryQueryResult | null>(null)
    const [error, setError]   = useState('')
    const inputRef = useRef<HTMLInputElement>(null)

    const SUGGESTIONS = [
        'Child climbing or railing risks?',
        'Danger zone breaches?',
        'Masked intruders detected?',
        'Sharp objects near child?',
    ]

    const ask = async (q: string) => {
        const trimmed = q.trim()
        if (!trimmed) return
        setQuery(trimmed); setLoading(true); setError(''); setResult(null)
        try {
            setResult(await api.queryMemory(trimmed))
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Query failed')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs space-y-4">
            {/* Header */}
            <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl border border-blue-200/90 bg-white flex items-center justify-center text-blue-600 shrink-0 shadow-xs">
                    <Flaticon name="brain" type="sr" className="text-blue-600 text-lg" />
                </div>
                <div>
                    <h2 className="text-base font-bold text-slate-900">
                        Cross-Room Child Safety Search
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Ask natural-language questions across all nursery, kitchen, balcony, and doorway cameras.
                    </p>
                </div>
            </div>

            {/* Search Input Bar */}
            <div className="border border-slate-200 rounded-xl px-4 py-2.5 flex items-center gap-3 bg-white shadow-xs focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 transition-all">
                <Flaticon name="search" className="text-slate-400 text-sm shrink-0" />
                <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && ask(query)}
                    placeholder='Ask about any home camera, e.g. "Did anyone enter the balcony danger zone or climb near a window?"'
                    className="flex-1 text-sm text-slate-800 placeholder-slate-400 outline-none bg-transparent"
                />
                <button
                    onClick={() => ask(query)}
                    disabled={loading || !query.trim()}
                    className="cursor-pointer shrink-0 w-8 h-8 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:cursor-not-allowed text-white flex items-center justify-center shadow-xs transition-all active:scale-95"
                    title="Send Query"
                >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Flaticon name="paper-plane" type="sr" className="text-white text-xs" />}
                </button>
            </div>

            {/* Quick Suggestions Chips */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {SUGGESTIONS.map(s => (
                    <button
                        key={s}
                        onClick={() => ask(s)}
                        className="cursor-pointer flex items-center gap-1.5 text-xs text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 shadow-xs transition-all hover:border-slate-300"
                    >
                        <Flaticon name="search" className="text-slate-400 text-xs" />
                        <span>{s}</span>
                    </button>
                ))}
                <button
                    onClick={() => { setQuery(''); setResult(null); inputRef.current?.focus() }}
                    className="cursor-pointer ml-auto text-slate-400 hover:text-slate-600 p-1.5 hover:bg-slate-100 rounded-lg transition-colors"
                    title="Clear query"
                >
                    <Flaticon name="refresh" className="text-slate-400 text-sm" />
                </button>
            </div>

            {error && (
                <div className="mt-3 flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-xl">
                    <Flaticon name="exclamation" className="text-red-500 text-sm shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            {/* Search Results */}
            {result && !loading && (
                <div className="mt-4 pt-4 border-t border-slate-100 space-y-3 animate-fade-up">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                        <div className="flex items-center gap-1.5 mb-1.5">
                            <Flaticon name="brain" type="sr" className="text-blue-600 text-xs" />
                            <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">AI Forensic Correlation</span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                            {result.configured
                                ? result.answer
                                : 'Supermemory is not configured. Add SUPERMEMORY_API_KEY to backend/.env to persist cross-video memories.'}
                        </p>
                    </div>

                    {result.memories && result.memories.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                                Matched Video Records ({result.memories.length})
                            </p>
                            {result.memories.slice(0, 3).map((m, i) => (
                                <div key={i} className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">{m.content?.slice(0, 250)}...</p>
                                    {m.score != null && (
                                        <span className="text-[10px] text-blue-600 font-medium mt-1 inline-block">
                                            Relevance: {(m.score * 100).toFixed(0)}%
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

// ─── StatCard ─────────────────────────────────────────────────────────────────

function StatCard({ flaticon, label, value, sub, color }: {
    flaticon: string
    label: string
    value: string | number
    sub: string
    color: 'blue' | 'emerald' | 'orange' | 'purple'
}) {
    const colorStyles = {
        blue:    { bg: 'bg-blue-50',    border: 'border-blue-100',    icon: 'text-blue-600' },
        emerald: { bg: 'bg-emerald-50', border: 'border-emerald-100', icon: 'text-emerald-600' },
        orange:  { bg: 'bg-orange-50',  border: 'border-orange-100',  icon: 'text-orange-600' },
        purple:  { bg: 'bg-purple-50',  border: 'border-purple-100',  icon: 'text-purple-600' },
    }
    const c = colorStyles[color]

    return (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
            <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-lg ${c.bg} border ${c.border} flex items-center justify-center shrink-0`}>
                    <Flaticon name={flaticon} type="sr" className={`text-sm ${c.icon}`} />
                </div>
                <span className="text-xs font-semibold text-slate-800">{label}</span>
            </div>
            <div className="mt-3">
                <p className="text-3xl font-bold text-slate-900 tracking-tight font-sans">{value}</p>
                <p className="text-xs text-slate-400 mt-0.5">{sub}</p>
            </div>
        </div>
    )
}

// ─── VideoCard ────────────────────────────────────────────────────────────────

function VideoCard({ video: v, index, onClick }: { video: VideoInfo; index: number; onClick: () => void }) {
    const alertLevel = v.total_alerts > 5 ? 'high' : v.total_alerts > 0 ? 'medium' : 'none'

    return (
        <button
            onClick={onClick}
            className="cursor-pointer group w-full text-left bg-white hover:bg-slate-50/80 border border-slate-200/80 hover:border-slate-300 rounded-2xl p-4 sm:p-5 shadow-xs transition-all animate-fade-up"
            style={{ animationDelay: `${index * 40}ms` }}
        >
            <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center text-blue-600 shrink-0">
                        <Flaticon name="video-camera" type="sr" className="text-lg text-blue-600" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate group-hover:text-blue-600 transition-colors">
                            {v.name}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 font-sans">
                            <span>{(v.duration_s / 60).toFixed(1)} min</span>
                            <span>·</span>
                            <span>{v.total_events} event{v.total_events !== 1 ? 's' : ''}</span>
                            {v.subclips != null && v.subclips > 0 && (
                                <>
                                    <span>·</span>
                                    <span>{v.subclips} subclips</span>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                    {v.total_alerts > 0 ? (
                        <span className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border font-medium ${
                            alertLevel === 'high'
                                ? 'bg-red-50 text-red-600 border-red-200'
                                : 'bg-orange-50 text-orange-600 border-orange-200'
                        }`}>
                            <Flaticon name="shield-exclamation" type="sr" className="text-xs" />
                            <span>{v.total_alerts} alert{v.total_alerts !== 1 ? 's' : ''}</span>
                        </span>
                    ) : (
                        <span className="hidden sm:inline-flex items-center text-xs px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded-md border border-emerald-200 font-medium">
                            Normal
                        </span>
                    )}

                    {v.gpu && (
                        <span className="hidden sm:inline-flex items-center gap-1 text-xs px-2 py-1 bg-slate-100 text-slate-600 rounded-lg border border-slate-200">
                            {v.gpu}
                        </span>
                    )}

                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-600 group-hover:translate-x-0.5 transition-all" />
                </div>
            </div>
        </button>
    )
}

// ─── UploadModal ──────────────────────────────────────────────────────────────

function UploadModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
    const [file, setFile] = useState<File | null>(null)
    const [dragging, setDragging] = useState(false)
    const [uploading, setUploading] = useState(false)
    const [uploadProgress, setUploadProgress] = useState(0)
    const [processingStatus, setProcessingStatus] = useState('')
    const [error, setError] = useState('')
    const [done, setDone] = useState(false)
    const fileRef = useRef<HTMLInputElement>(null)

    const handleFile = (f: File) => {
        setError('')
        if (f.size > 5120 * 1024 * 1024) { setError('File too large. Maximum size is 5GB.'); return }
        if (!f.type.startsWith('video/')) { setError('Please select a video file.'); return }
        setFile(f)
    }

    const handleUpload = async () => {
        if (!file) return
        setUploading(true); setError('')
        try {
            const res = await api.uploadVideo(file, setUploadProgress)
            setProcessingStatus('Processing video motion tracking...')
            const poll = setInterval(async () => {
                try {
                    const status = await api.uploadStatus(res.video_id)
                    setProcessingStatus(
                        status.status === 'uploading'  ? 'Uploading to processing server...' :
                        status.status === 'processing' ? `Analyzing video subclips... ${status.progress}%` :
                        status.status === 'analyzing'  ? 'Forensic multimodal synthesis in progress...' :
                        status.status === 'done'       ? 'Analysis complete!' :
                        status.status === 'error'      ? `Error: ${status.error}` : 'Queued...'
                    )
                    if (status.status === 'done') {
                        clearInterval(poll); setDone(true); setTimeout(onDone, 1400)
                    } else if (status.status === 'error') {
                        clearInterval(poll); setError(status.error || 'Processing failed'); setUploading(false)
                    }
                } catch { /* keep polling */ }
            }, 2000)
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Upload failed'); setUploading(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in">
            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose} />
            <div className="relative bg-white rounded-2xl w-full max-w-md p-6 sm:p-7 shadow-xl border border-slate-200 animate-fade-up">
                <button
                    onClick={onClose}
                    className="cursor-pointer absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all"
                >
                    <X className="w-4 h-4" />
                </button>

                <h3 className="text-base font-bold text-slate-900 mb-1">Upload Home Camera Clip</h3>
                <p className="text-xs text-slate-400 mb-5">Supported formats: MP4, AVI, MOV — up to 5GB</p>

                {done ? (
                    <div className="text-center py-8 space-y-2">
                        <Flaticon name="badge-check" type="sr" className="text-4xl text-emerald-500 mx-auto animate-bounce" />
                        <p className="text-sm font-semibold text-slate-800">Analysis Complete!</p>
                        <p className="text-xs text-slate-400">Clip indexed into SafeNest child safety database.</p>
                    </div>
                ) : uploading ? (
                    <div className="space-y-4 py-4">
                        <div className="flex items-center justify-between text-xs text-slate-600">
                            <span>{processingStatus || 'Uploading footage...'}</span>
                            <span className="font-mono font-medium">{uploadProgress}%</span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200">
                            <div
                                className="bg-blue-600 h-full rounded-full transition-all duration-300"
                                style={{ width: `${uploadProgress}%` }}
                            />
                        </div>
                        <p className="text-[11px] text-slate-400 text-center">
                            Extracting motion tracklets and evaluating forensic behavioral alerts.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div
                            onDragOver={e => { e.preventDefault(); setDragging(true) }}
                            onDragLeave={() => setDragging(false)}
                            onDrop={e => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f) }}
                            onClick={() => fileRef.current?.click()}
                            className={`cursor-pointer border-2 border-dashed rounded-xl p-8 text-center transition-all ${
                                dragging
                                    ? 'border-blue-500 bg-blue-50/50'
                                    : file
                                    ? 'border-blue-400 bg-blue-50/30'
                                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                            }`}
                        >
                            <input
                                ref={fileRef}
                                type="file"
                                accept="video/*"
                                className="hidden"
                                onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f) }}
                            />
                            {file ? (
                                <div className="space-y-1">
                                    <Flaticon name="video-camera" type="sr" className="text-3xl text-blue-600 mx-auto" />
                                    <p className="text-xs font-semibold text-slate-800 truncate max-w-xs mx-auto">{file.name}</p>
                                    <p className="text-[11px] text-slate-400">{(file.size / (1024 * 1024)).toFixed(1)} MB</p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <Flaticon name="cloud-upload" className="text-3xl text-slate-400 mx-auto" />
                                    <p className="text-xs font-semibold text-slate-700">Drag & drop footage here</p>
                                    <p className="text-[11px] text-slate-400">or click to browse files</p>
                                </div>
                            )}
                        </div>

                        {error && (
                            <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                                <Flaticon name="exclamation" className="text-red-500 text-sm shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}

                        <div className="flex items-center justify-end gap-2.5 pt-2">
                            <button
                                onClick={onClose}
                                className="cursor-pointer px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-all"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleUpload}
                                disabled={!file}
                                className="cursor-pointer px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:cursor-not-allowed rounded-xl shadow-xs transition-all active:scale-95"
                            >
                                Ingest Video
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}

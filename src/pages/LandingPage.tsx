import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Flaticon } from '../components/Flaticon'
import { LensQLLogo } from '../components/LensQLLogo'

export default function LandingPage() {
    const navigate = useNavigate()

    // Interactive Hero Prompts State
    const [heroPromptIdx, setHeroPromptIdx] = useState(0)
    const HERO_PROMPTS = [
        {
            q: "Is the child safe in the living room?",
            answer: "1 person detected in the living room play area. Staying safely inside the safe zone and clear of the balcony railing hazard geofence.",
            cam: "Living Room · Cam 03",
            time: "Today, 10:24 AM",
            img: "/cam-entrance.jpg",
            tag: "CHILD SAFE",
            hasBox: true
        },
        {
            q: "Any danger zone or climbing alerts?",
            answer: "All 4 active home room monitors operating within safe baselines. 0 danger-zone breaches, 0 climbing hazards, and 0 sharp object alerts in the last hour.",
            cam: "All Home Rooms (4 active)",
            time: "Today, 10:25 AM",
            img: "/cam-loading.jpg",
            tag: "ALL CLEAR",
            hasBox: false
        },
        {
            q: "Did anyone enter the kitchen stove zone?",
            answer: "0 children detected inside the Kitchen Stove hazard boundary. Adult caregiver supervised briefly at 10:12 AM with zero unattended sharp hazards.",
            cam: "Kitchen · Cam 02",
            time: "Today, 10:26 AM",
            img: "/cam-parking.jpg",
            tag: "ZONE GUARDED",
            hasBox: false
        },
        {
            q: "Show me recent parent alerts",
            answer: "0 critical parent calls triggered. SafeNest Night Watch stood by cleanly and logged all room motion windows into searchable local history.",
            cam: "SafeNest Guardian",
            time: "Today, 10:27 AM",
            img: "/cam-warehouse.jpg",
            tag: "SAFE REPORT",
            hasBox: false
        }
    ]

    // Interactive Sandbox Queries
    const [selectedQuery, setSelectedQuery] = useState(0)
    const DEMO_QUERIES = [
        {
            q: "Did anyone enter the balcony danger zone or climb near the railing?",
            badge: "STAGE C · PARENT CALL",
            badgeCls: "bg-red-50 text-red-600 border-red-200",
            time: "00:14 – 00:26",
            cam: "CAM-01 · Balcony & Window",
            synopsis: "Subject crossed into the Balcony Danger Zone geofence and reached toward the railing height. Stage C instant parent voice call dispatched to registered phone.",
            intent: "danger_zone_breach",
            matchScore: 98.6
        },
        {
            q: "Were any sharp kitchen objects or knives left within reach?",
            badge: "STAGE C · SHARP HAZARD",
            badgeCls: "bg-orange-50 text-orange-600 border-orange-200",
            time: "01:05 – 01:28",
            cam: "CAM-02 · Kitchen Counter",
            synopsis: "YOLO detected knife/scissors class on counter while child tracklet approached counter edge. Alert flagged and parent phone notified.",
            intent: "sharp_object_hazard",
            matchScore: 94.2
        },
        {
            q: "Was there any movement during Night Watch after 11 PM?",
            badge: "STAGE B · NIGHT WATCH",
            badgeCls: "bg-amber-50 text-amber-700 border-amber-200",
            time: "02:40 – 02:48",
            cam: "CAM-03 · Nursery & Hallway",
            synopsis: "Unattended bedroom doorway movement detected while Night Watch mode was active. CLIP + Qwen2.5-VL logged summary and pinged parent receiver.",
            intent: "night_watch_activity",
            matchScore: 91.0
        }
    ]

    return (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col font-sans selection:bg-blue-600 selection:text-white relative overflow-x-hidden">
            {/* Top Navigation Bar */}
            <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
                    {/* Brand */}
                    <div
                        onClick={() => navigate('/')}
                        className="cursor-pointer flex items-center gap-2.5 group"
                    >
                        <LensQLLogo className="w-9 h-9" showText textClassName="text-xl font-extrabold tracking-tight text-slate-900" />
                    </div>

                    {/* Nav Links */}
                    <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
                        <a href="#home" className="text-blue-600 font-semibold relative py-1 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-blue-600">
                            Home
                        </a>
                        <a href="#features" className="hover:text-blue-600 transition-colors py-1">
                            Features
                        </a>
                        <a href="#capabilities" className="hover:text-blue-600 transition-colors py-1 flex items-center gap-1">
                            <span>Solutions</span>
                            <Flaticon name="angle-small-down" className="text-xs" />
                        </a>
                        <a href="#architecture" className="hover:text-blue-600 transition-colors py-1">
                            Pricing
                        </a>
                        <a href="#demo" className="hover:text-blue-600 transition-colors py-1 flex items-center gap-1">
                            <span>Resources</span>
                            <Flaticon name="angle-small-down" className="text-xs" />
                        </a>
                    </nav>

                    {/* Header Action Buttons */}
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => navigate('/dashboard')}
                            className="cursor-pointer hidden sm:flex items-center px-4.5 py-2 text-sm font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-full transition-colors"
                        >
                            Login
                        </button>
                        <button
                            onClick={() => navigate('/dashboard')}
                            className="cursor-pointer flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-full shadow-xs transition-all active:scale-95"
                        >
                            <span>Get Started</span>
                            <Flaticon name="arrow-small-right" className="text-sm" />
                        </button>
                    </div>
                </div>
            </header>

            {/* Hero Section */}
            <section id="home" className="relative pt-10 pb-16 lg:pt-16 lg:pb-24 overflow-hidden">
                {/* Ambient Soft Blue Radial Glow */}
                <div className="absolute top-0 right-0 -mr-40 -mt-20 w-[680px] h-[680px] bg-gradient-to-bl from-blue-200/40 via-sky-100/25 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />
                <div className="absolute bottom-10 left-10 w-[420px] h-[420px] bg-gradient-to-tr from-blue-100/30 via-indigo-50/20 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />

                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
                        {/* Left Column: Headline & Value Proposition */}
                        <div className="lg:col-span-5 space-y-6 text-left">
                            {/* Category Pill */}
                            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 border border-slate-200 text-slate-700 text-xs font-semibold shadow-xs">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                <span>AI Household Child Safety &amp; Home Guardian</span>
                            </div>

                            {/* Main Headline */}
                            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold text-slate-900 tracking-tight leading-[1.12]">
                                Smarter Home Cams.<br />
                                Proactive Child Safety.<br />
                                <span className="text-blue-600">Instant Parent Calls.</span>
                            </h1>

                            {/* Subtitle */}
                            <p className="text-sm sm:text-base text-slate-500 leading-relaxed font-normal max-w-lg">
                                SafeNest monitors nurseries, balconies, kitchens, and entryways using local vision and multimodal AI — catching danger-zone breaches, climbing risks, sharp objects, and masked intruders while calling parents immediately.
                            </p>

                            {/* Action Buttons */}
                            <div className="pt-2 flex flex-wrap items-center gap-3.5">
                                <button
                                    onClick={() => navigate('/dashboard')}
                                    className="cursor-pointer px-6 py-3 rounded-full text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm hover:shadow transition-all flex items-center gap-2 active:scale-95"
                                >
                                    <span>Get Started Free</span>
                                    <Flaticon name="arrow-small-right" className="text-base" />
                                </button>
                                <button
                                    onClick={() => {
                                        const el = document.getElementById('demo')
                                        el?.scrollIntoView({ behavior: 'smooth' })
                                    }}
                                    className="cursor-pointer px-6 py-3 rounded-full text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 shadow-xs transition-all flex items-center gap-2"
                                >
                                    <div className="w-5 h-5 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-[10px] pl-0.5">
                                        ▶
                                    </div>
                                    <span>Watch Demo</span>
                                </button>
                            </div>

                            {/* 3 Micro Feature Indicators */}
                            <div className="pt-6 grid grid-cols-3 gap-3 border-t border-slate-200/80">
                                <div className="flex items-start gap-2.5">
                                    <div className="text-blue-600 text-base mt-0.5">
                                        <Flaticon name="display" className="text-blue-600" />
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-slate-900 leading-tight">Danger Geofences</p>
                                        <p className="text-[11px] text-slate-400 mt-0.5 leading-tight">Balcony, stove &amp; exit zones</p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-2.5">
                                    <div className="text-blue-600 text-base mt-0.5">
                                        <Flaticon name="brain" type="sr" className="text-blue-600" />
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-slate-900 leading-tight">Reasoning AI</p>
                                        <p className="text-[11px] text-slate-400 mt-0.5 leading-tight">Understands child hazards</p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-2.5">
                                    <div className="text-blue-600 text-base mt-0.5">
                                        <Flaticon name="comment-alt-dots" className="text-blue-600" />
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-slate-900 leading-tight">Instant Call Alert</p>
                                        <p className="text-[11px] text-slate-400 mt-0.5 leading-tight">Spoken voice alerts on phone</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Right Column: 3D Angled Perspective Dashboard Mockup */}
                        <div className="lg:col-span-7 relative">
                            {/* Glowing backdrop halo */}
                            <div className="absolute -inset-4 bg-gradient-to-tr from-blue-300/30 via-indigo-200/20 to-sky-100/10 rounded-3xl blur-2xl -z-10 pointer-events-none" />

                            {/* 3D Perspective Wrapper */}
                            <div
                                className="w-full transition-transform duration-500 hover:rotate-0"
                                style={{
                                    transform: 'perspective(1400px) rotateY(-7deg) rotateX(3deg)',
                                    transformStyle: 'preserve-3d'
                                }}
                            >
                                <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-2xl overflow-hidden text-left">
                                    {/* Mockup Top Header */}
                                    <div className="px-4 py-3 border-b border-slate-200/80 flex items-center justify-between bg-slate-50/50">
                                        <div className="flex items-center gap-3">
                                            <div className="flex items-center gap-2">
                                                <LensQLLogo className="w-5 h-5" />
                                                <span className="text-xs font-bold text-slate-900">SafeNest AI</span>
                                            </div>
                                            <div className="hidden sm:flex items-center gap-2 pl-2">
                                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                                    <span>Live</span>
                                                </span>
                                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-medium border border-slate-200">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                                    <span>200+ cameras online</span>
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2.5">
                                            <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center text-xs">
                                                <Flaticon name="bell" className="text-slate-600" />
                                            </div>
                                            <div className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold text-[10px] flex items-center justify-center shadow-xs">
                                                PK
                                            </div>
                                        </div>
                                    </div>

                                    {/* Mockup Interior Grid: Sidebar + Live Monitoring + Ask AI */}
                                    <div className="grid grid-cols-12 min-h-[380px]">
                                        {/* Mini Mockup Sidebar (2 cols) */}
                                        <div className="col-span-2 border-r border-slate-100 p-2.5 space-y-1 hidden sm:block bg-white">
                                            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs">
                                                <Flaticon name="apps" className="text-xs" />
                                                <span>Dashboard</span>
                                            </div>
                                            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-50 text-xs">
                                                <Flaticon name="video-camera" className="text-xs text-slate-400" />
                                                <span>Cameras</span>
                                            </div>
                                            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-50 text-xs">
                                                <Flaticon name="triangle-warning" className="text-xs text-slate-400" />
                                                <span>Incidents</span>
                                            </div>
                                            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-50 text-xs">
                                                <Flaticon name="chart-histogram" className="text-xs text-slate-400" />
                                                <span>Reports</span>
                                            </div>
                                            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-50 text-xs">
                                                <Flaticon name="settings" className="text-xs text-slate-400" />
                                                <span>Settings</span>
                                            </div>
                                        </div>

                                        {/* Live Monitoring (5 cols on lg) */}
                                        <div className="col-span-12 sm:col-span-6 lg:col-span-5 p-3 border-r border-slate-100 space-y-2.5 bg-slate-50/30">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-bold text-slate-900">Live Monitoring</span>
                                                <button
                                                    onClick={() => navigate('/dashboard')}
                                                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                                                >
                                                    <span>View All</span>
                                                    <Flaticon name="arrow-small-right" className="text-[10px]" />
                                                </button>
                                            </div>

                                            {/* 2x2 Camera Feed Grid */}
                                            <div className="grid grid-cols-2 gap-2">
                                                {/* Cam 1: Balcony */}
                                                <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-900 aspect-video group">
                                                    <img
                                                        src="/cam-warehouse.jpg"
                                                        alt="Balcony Cam 01"
                                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                    />
                                                    <div className="absolute top-1 left-1 flex items-center gap-1 bg-slate-900/80 backdrop-blur-xs px-1.5 py-0.5 rounded text-[8px] text-white font-mono">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                                        <span>Balcony · Cam 01</span>
                                                    </div>
                                                </div>

                                                {/* Cam 2: Kitchen */}
                                                <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-900 aspect-video group">
                                                    <img
                                                        src="/cam-parking.jpg"
                                                        alt="Kitchen Cam 02"
                                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                    />
                                                    <div className="absolute top-1 left-1 flex items-center gap-1 bg-slate-900/80 backdrop-blur-xs px-1.5 py-0.5 rounded text-[8px] text-white font-mono">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                                        <span>Kitchen · Cam 02</span>
                                                    </div>
                                                </div>

                                                {/* Cam 3: Living Room */}
                                                <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-900 aspect-video group">
                                                    <img
                                                        src="/cam-entrance.jpg"
                                                        alt="Living Room Cam 03"
                                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                    />
                                                    {/* AI Bounding Box overlay */}
                                                    <div className="absolute inset-y-[20%] inset-x-[36%] border-2 border-red-500 rounded-xs pointer-events-none animate-pulse">
                                                        <div className="absolute -top-3 left-0 bg-red-600 text-white text-[7px] font-mono px-1 py-0.2 rounded font-bold">
                                                            SAFE ZONE 98%
                                                        </div>
                                                    </div>
                                                    <div className="absolute top-1 left-1 flex items-center gap-1 bg-slate-900/80 backdrop-blur-xs px-1.5 py-0.5 rounded text-[8px] text-white font-mono">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-ping" />
                                                        <span>Living Room · Cam 03</span>
                                                    </div>
                                                </div>

                                                {/* Cam 4: Nursery */}
                                                <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-900 aspect-video group">
                                                    <img
                                                        src="/cam-loading.jpg"
                                                        alt="Nursery Cam 04"
                                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                    />
                                                    <div className="absolute top-1 left-1 flex items-center gap-1 bg-slate-900/80 backdrop-blur-xs px-1.5 py-0.5 rounded text-[8px] text-white font-mono">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                                        <span>Nursery · Cam 04</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Ask SafeNest AI Panel (5 cols) */}
                                        <div className="col-span-12 sm:col-span-6 lg:col-span-5 p-3 flex flex-col justify-between space-y-2.5 bg-white">
                                            <div className="space-y-2.5">
                                                {/* Panel Title */}
                                                <div className="flex items-center gap-1.5">
                                                    <Flaticon name="sparkles" className="text-blue-600 text-xs" />
                                                    <span className="text-xs font-bold text-slate-900">Ask SafeNest AI</span>
                                                </div>

                                                {/* User Query Bubble */}
                                                <div className="bg-slate-100 rounded-xl px-3 py-2 flex items-center justify-between text-xs text-slate-800">
                                                    <span className="font-medium text-[11px] leading-tight">
                                                        {HERO_PROMPTS[heroPromptIdx].q}
                                                    </span>
                                                    <div className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0 ml-2">
                                                        <Flaticon name="arrow-small-right" className="text-xs" />
                                                    </div>
                                                </div>

                                                {/* AI Response Card */}
                                                <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50/60 space-y-2 text-left">
                                                    <div className="flex items-center gap-2">
                                                        <LensQLLogo className="w-4 h-4" />
                                                        <span className="text-[10px] font-bold text-slate-800">SafeNest Intelligence</span>
                                                        <span className="text-[9px] font-mono text-slate-400 ml-auto">
                                                            {HERO_PROMPTS[heroPromptIdx].time}
                                                        </span>
                                                    </div>

                                                    <p className="text-[11px] text-slate-600 leading-relaxed font-sans">
                                                        {HERO_PROMPTS[heroPromptIdx].answer}
                                                    </p>

                                                    {/* Detection Thumbnail Crop */}
                                                    <div className="relative rounded-lg overflow-hidden border border-slate-200 h-20 w-full bg-slate-900">
                                                        <img
                                                            src={HERO_PROMPTS[heroPromptIdx].img}
                                                            alt="Event crop"
                                                            className="w-full h-full object-cover"
                                                        />
                                                        {HERO_PROMPTS[heroPromptIdx].hasBox && (
                                                            <div className="absolute inset-y-[15%] inset-x-[38%] border-2 border-red-500 rounded-xs pointer-events-none">
                                                                <span className="absolute -top-3 left-0 bg-red-600 text-white text-[7px] font-mono px-1 py-0.2 rounded font-bold">
                                                                    PERSON 98%
                                                                </span>
                                                            </div>
                                                        )}
                                                        <div className="absolute bottom-1 left-1 bg-slate-900/80 px-1.5 py-0.5 rounded text-[8px] text-white font-mono">
                                                            {HERO_PROMPTS[heroPromptIdx].cam}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Quick Prompt Suggestions */}
                                            <div className="space-y-1.5 pt-1">
                                                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                                                    Interactive Queries:
                                                </span>
                                                <div className="flex flex-wrap gap-1">
                                                    {HERO_PROMPTS.map((item, idx) => (
                                                        <button
                                                            key={idx}
                                                            onClick={() => setHeroPromptIdx(idx)}
                                                            className={`cursor-pointer px-2 py-1 rounded-md text-[10px] font-medium transition-all ${
                                                                heroPromptIdx === idx
                                                                    ? 'bg-blue-600 text-white shadow-xs'
                                                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                                            }`}
                                                        >
                                                            {item.q}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Bottom Value Props Bar (Directly beneath Hero) */}
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14 sm:mt-20">
                    <div className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:divide-x lg:divide-slate-200/80">
                        {/* 1. Smarter Detection */}
                        <div className="flex items-start gap-3.5 lg:pr-6 text-left">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                                <Flaticon name="crosshair" className="text-lg text-blue-600" />
                            </div>
                            <div>
                                <h4 className="text-sm font-bold text-slate-900 leading-snug">Smarter Detection</h4>
                                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                    Identifies objects, behaviours and context — not just movement.
                                </p>
                            </div>
                        </div>

                        {/* 2. Reasoning AI */}
                        <div className="flex items-start gap-3.5 lg:px-6 text-left">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                                <Flaticon name="brain" type="sr" className="text-lg text-blue-600" />
                            </div>
                            <div>
                                <h4 className="text-sm font-bold text-slate-900 leading-snug">Reasoning AI</h4>
                                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                    Understands what's happening and why it matters.
                                </p>
                            </div>
                        </div>

                        {/* 3. Natural Language Queries */}
                        <div className="flex items-start gap-3.5 lg:px-6 text-left">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                                <Flaticon name="comment-alt-dots" className="text-lg text-blue-600" />
                            </div>
                            <div>
                                <h4 className="text-sm font-bold text-slate-900 leading-snug">Natural Language Queries</h4>
                                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                    Ask questions in plain English and get real-time answers.
                                </p>
                            </div>
                        </div>

                        {/* 4. Built for Enterprise */}
                        <div className="flex items-start gap-3.5 lg:pl-6 text-left">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                                <Flaticon name="shield-check" type="sr" className="text-lg text-blue-600" />
                            </div>
                            <div>
                                <h4 className="text-sm font-bold text-slate-900 leading-snug">Built for Enterprise</h4>
                                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                    Secure, scalable and reliable for large-scale deployments.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Surveillance Section: More cameras. Less certainty. */}
            <section id="features" className="py-16 md:py-24 bg-white border-y border-slate-200/80">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 text-left">
                    {/* Header: Left Aligned */}
                    <div className="space-y-4 max-w-2xl">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-blue-200 text-blue-600 text-xs font-semibold shadow-2xs">
                            <span className="w-2 h-2 rounded-full bg-blue-600" />
                            <span>CHILD SAFETY MONITORING</span>
                        </div>
                        <h2 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.15]">
                            Passive baby cams.<br />
                            <span className="text-blue-600">Vs. Active AI Protection.</span>
                        </h2>
                        <p className="text-sm sm:text-base text-slate-500 leading-relaxed">
                            Ordinary home cameras only record after an accident happens.<br className="hidden sm:inline" />
                            SafeNest watches restricted zones, sharp objects, and falls — ringing parents before danger escalates.
                        </p>
                    </div>

                    {/* 2-Column Comparison Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 items-stretch">
                        {/* Traditional CCTV Card */}
                        <div className="bg-[#F8FAFC] border border-slate-200/90 rounded-3xl p-6 sm:p-9 space-y-6 flex flex-col justify-between shadow-xs">
                            <div>
                                {/* Header */}
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 rounded-2xl bg-slate-200/70 text-slate-700 flex items-center justify-center shrink-0">
                                        <Flaticon name="video-camera" className="text-xl text-slate-700" />
                                    </div>
                                    <div>
                                        <h3 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
                                            Traditional CCTV
                                        </h3>
                                        <span className="inline-block mt-1 px-3 py-0.5 rounded-full bg-slate-200/60 text-slate-600 text-xs font-medium">
                                            Reactive monitoring
                                        </span>
                                    </div>
                                </div>

                                <div className="border-b border-slate-200/80 my-6" />

                                {/* 4 Items */}
                                <div className="space-y-5">
                                    {/* 1. Delayed detection */}
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-8 h-8 rounded-full bg-slate-200/60 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                                            <Flaticon name="clock" className="text-sm" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold text-slate-900 leading-tight">
                                                Delayed detection
                                            </h4>
                                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                                Issues are discovered after incidents occur.
                                            </p>
                                        </div>
                                    </div>

                                    {/* 2. Manual investigation */}
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-8 h-8 rounded-full bg-slate-200/60 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                                            <Flaticon name="play" className="text-xs" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold text-slate-900 leading-tight">
                                                Manual investigation
                                            </h4>
                                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                                Hours spent reviewing footage.
                                            </p>
                                        </div>
                                    </div>

                                    {/* 3. No intelligent search */}
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-8 h-8 rounded-full bg-slate-200/60 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                                            <Flaticon name="search" className="text-xs" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold text-slate-900 leading-tight">
                                                No intelligent search
                                            </h4>
                                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                                Finding a person requires manual scrubbing.
                                            </p>
                                        </div>
                                    </div>

                                    {/* 4. Human fatigue */}
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-8 h-8 rounded-full bg-slate-200/60 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                                            <Flaticon name="users" className="text-xs" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold text-slate-900 leading-tight">
                                                Human fatigue
                                            </h4>
                                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                                Critical moments can go unnoticed.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* LensQL AI Card */}
                        <div className="bg-white border-2 border-blue-200/90 rounded-3xl p-6 sm:p-9 space-y-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
                            {/* Ambient subtle light blue corner tint */}
                            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-100/40 rounded-full blur-2xl -z-10 pointer-events-none" />

                            <div>
                                {/* Header */}
                                <div className="flex items-center gap-4">
                                    <LensQLLogo className="w-12 h-12" />
                                    <div>
                                        <h3 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
                                            SafeNest AI
                                        </h3>
                                        <span className="inline-block mt-1 px-3 py-0.5 rounded-full bg-blue-100 text-blue-700 text-xs font-semibold">
                                            Proactive Child Guardian
                                        </span>
                                    </div>
                                </div>

                                <div className="border-b border-blue-100 my-6" />

                                {/* 4 Items */}
                                <div className="space-y-5">
                                    {/* 1. Real-time detection */}
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                                            <Flaticon name="bolt" type="sr" className="text-xs text-blue-600" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold text-slate-900 leading-tight">
                                                Real-time detection
                                            </h4>
                                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                                Potential threats are identified instantly.
                                            </p>
                                        </div>
                                    </div>

                                    {/* 2. Automated investigation */}
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                                            <Flaticon name="display" className="text-xs text-blue-600" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold text-slate-900 leading-tight">
                                                Automated investigation
                                            </h4>
                                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                                Quickly locate relevant footage.
                                            </p>
                                        </div>
                                    </div>

                                    {/* 3. Natural language search */}
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                                            <Flaticon name="comment-alt-dots" className="text-xs text-blue-600" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold text-slate-900 leading-tight">
                                                Natural language search
                                            </h4>
                                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                                Find people and events using simple queries.
                                            </p>
                                        </div>
                                    </div>

                                    {/* 4. Intelligent analysis */}
                                    <div className="flex items-start gap-3.5">
                                        <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                                            <Flaticon name="stats" className="text-xs text-blue-600" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold text-slate-900 leading-tight">
                                                Intelligent analysis
                                            </h4>
                                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                                Understand context and suspicious behaviour.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Core Capabilities Bento */}
            <section id="capabilities" className="py-16 md:py-24 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                <div className="text-center max-w-2xl mx-auto space-y-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-3.5 py-1 rounded-full border border-blue-200">
                        PRODUCT PILLARS
                    </span>
                    <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                        Built for Proactive Household Child Safety.
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                        Combining real-time edge tracking with multimodal behavioral understanding and instant parent alerts.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
                    {/* Capability 1 */}
                    <div className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-7 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
                        <div>
                            <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 mb-5">
                                <Flaticon name="pulse" className="text-xl text-blue-600" />
                            </div>
                            <h3 className="text-base font-bold text-slate-900 mb-2">
                                Autonomous Anomaly Tracking
                            </h3>
                            <p className="text-xs text-slate-500 leading-relaxed mb-4">
                                Hardware-accelerated tracking engines process 50+ FPS directly on stream, continuously calculating velocity vectors, spatial bounding boxes, and perimeter dwell times.
                            </p>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/60 text-[11px] font-mono text-slate-600 flex items-center justify-between">
                            <span>Tracklet Latency:</span>
                            <span className="text-blue-600 font-bold">18.2ms / frame</span>
                        </div>
                    </div>

                    {/* Capability 2 */}
                    <div className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-7 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
                        <div>
                            <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-5">
                                <Flaticon name="brain" type="sr" className="text-xl text-indigo-600" />
                            </div>
                            <h3 className="text-base font-bold text-slate-900 mb-2">
                                Multimodal Behavioral Intent
                            </h3>
                            <p className="text-xs text-slate-500 leading-relaxed mb-4">
                                Cognitive vision models analyze behavioral nuance—differentiating between routine staff movements versus suspicious, evasive, or high-risk actions.
                            </p>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/60 text-[11px] font-mono text-slate-600 flex items-center justify-between">
                            <span>Verification Logic:</span>
                            <span className="text-indigo-600 font-bold">Multi-Stage Consensus</span>
                        </div>
                    </div>

                    {/* Capability 3 */}
                    <div className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-7 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow">
                        <div>
                            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 mb-5">
                                <Flaticon name="search" className="text-xl text-emerald-600" />
                            </div>
                            <h3 className="text-base font-bold text-slate-900 mb-2">
                                Cross-Modal Natural Language Search
                            </h3>
                            <p className="text-xs text-slate-500 leading-relaxed mb-4">
                                High-dimensional semantic indexing maps visual keyframes and natural language into a unified vector space for sub-second search across distributed feeds.
                            </p>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/60 text-[11px] font-mono text-slate-600 flex items-center justify-between">
                            <span>Vector Similarity:</span>
                            <span className="text-emerald-600 font-bold">Cosine (Sub-50ms)</span>
                        </div>
                    </div>
                </div>
            </section>

            {/* Interactive Query Sandbox */}
            <section id="demo" className="py-16 md:py-24 bg-white border-t border-slate-200/80">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                    <div className="text-center max-w-xl mx-auto space-y-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-3.5 py-1 rounded-full border border-blue-200">
                            INTERACTIVE FORENSIC SEARCH
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                            Experience Natural Language Video Retrieval
                        </h2>
                        <p className="text-xs text-slate-500">
                            Click an example query below to see how SafeNest AI detects child hazards and answers parents instantly.
                        </p>
                    </div>

                    {/* Query Pills */}
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                        {DEMO_QUERIES.map((item, idx) => (
                            <button
                                key={idx}
                                onClick={() => setSelectedQuery(idx)}
                                className={`cursor-pointer px-4.5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-all border ${
                                    selectedQuery === idx
                                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                }`}
                            >
                                {item.q}
                            </button>
                        ))}
                    </div>

                    {/* Result Preview Box */}
                    {DEMO_QUERIES[selectedQuery] && (
                        <div className="bg-[#F8FAFC] border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-4 text-left animate-fade-in">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                                <div className="flex items-center gap-2">
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${DEMO_QUERIES[selectedQuery].badgeCls}`}>
                                        {DEMO_QUERIES[selectedQuery].badge}
                                    </span>
                                    <span className="text-xs font-mono font-bold text-slate-700">
                                        {DEMO_QUERIES[selectedQuery].cam}
                                    </span>
                                </div>
                                <div className="flex items-center gap-3 text-xs font-mono text-slate-500">
                                    <span>Timecode: <strong className="text-blue-600 font-bold">{DEMO_QUERIES[selectedQuery].time}</strong></span>
                                    <span>·</span>
                                    <span>Match: <strong className="text-emerald-600 font-bold">{DEMO_QUERIES[selectedQuery].matchScore}%</strong></span>
                                </div>
                            </div>

                            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                                {DEMO_QUERIES[selectedQuery].synopsis}
                            </p>

                            <div className="pt-2 flex items-center justify-between text-xs">
                                <span className="text-[11px] font-mono text-slate-400">Classified Intent: #{DEMO_QUERIES[selectedQuery].intent}</span>
                                <button
                                    onClick={() => navigate('/dashboard')}
                                    className="cursor-pointer font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                                >
                                    <span>Inspect in Full Console</span>
                                    <Flaticon name="arrow-small-right" className="text-xs" />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </section>

            {/* Architecture Overview */}
            <section id="architecture" className="py-16 md:py-24 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                <div className="text-center max-w-2xl mx-auto space-y-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-3.5 py-1 rounded-full border border-blue-200">
                        HIERARCHICAL ENGINE
                    </span>
                    <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                        Pyramid of Compute: How We Process at Scale
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                        Heavy vision-language models cannot run on every raw frame. SafeNest cascades compute across 4 layers to achieve real-time child hazard protection without cloud lag.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-left">
                    <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600 uppercase">Layer 1 · CPU</span>
                        <h4 className="text-sm font-bold text-slate-900">Motion Slicing</h4>
                        <p className="text-xs text-slate-500 leading-relaxed">
                            Frame differencing optical velocity drops 75% of static, empty footage before touching neural inference.
                        </p>
                    </div>

                    <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-600 uppercase">Layer 2 · Edge Neural</span>
                        <h4 className="text-sm font-bold text-slate-900">Spatial Perception</h4>
                        <p className="text-xs text-slate-500 leading-relaxed">
                            Extracts spatial bounding boxes, entity counts, and velocity vectors at 50+ FPS real-time.
                        </p>
                    </div>

                    <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-600 uppercase">Layer 3 · Vector Index</span>
                        <h4 className="text-sm font-bold text-slate-900">Semantic Embeddings</h4>
                        <p className="text-xs text-slate-500 leading-relaxed">
                            Encodes keyframes into high-density vectors stored for sub-50ms cosine similarity natural language search.
                        </p>
                    </div>

                    <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-600 uppercase">Layer 4 · Cognitive Core</span>
                        <h4 className="text-sm font-bold text-slate-900">Behavioral Reasoning</h4>
                        <p className="text-xs text-slate-500 leading-relaxed">
                            Synthesizes forensic narrative, confirms suspicious intent, and categorizes high-priority threat levels.
                        </p>
                    </div>
                </div>
            </section>

            {/* Bottom Call to Action Banner */}
            <section className="py-16 md:py-24 bg-gradient-to-b from-white to-blue-50/60 border-t border-slate-200/80 text-center">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
                    <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                        Turn Every Home Camera Into an Intelligent Child Guardian.
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                        Ready to see SafeNest protect balconies, kitchens, and nurseries with real-time AI and parent call alerts? Open the live console or run compute benchmarks.
                    </p>
                    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                        <button
                            onClick={() => navigate('/dashboard')}
                            className="cursor-pointer w-full sm:w-auto flex items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-full shadow-md transition-all active:scale-95"
                        >
                            <span>Get Started Free</span>
                            <Flaticon name="arrow-small-right" className="text-sm" />
                        </button>
                        <button
                            onClick={() => navigate('/benchmarks')}
                            className="cursor-pointer w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-full shadow-xs transition-all"
                        >
                            <Flaticon name="stats" className="text-slate-500 text-xs" />
                            <span>System Compute Benchmarks</span>
                        </button>
                    </div>
                </div>
            </section>

            {/* Enterprise Footer */}
            <footer className="bg-white border-t border-slate-200 py-8 text-xs text-slate-500">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                        <LensQLLogo className="w-5 h-5" />
                        <span className="font-bold text-slate-800">SafeNest AI · Child Safety Monitor</span>
                        <span>© 2026</span>
                    </div>

                    <div className="flex items-center gap-6 font-medium text-slate-600">
                        <button onClick={() => navigate('/dashboard')} className="hover:text-blue-600 cursor-pointer">Console</button>
                        <button onClick={() => navigate('/benchmarks')} className="hover:text-blue-600 cursor-pointer">Benchmarks</button>
                        <a href="#features" className="hover:text-blue-600">Features</a>
                        <a href="#architecture" className="hover:text-blue-600">Architecture</a>
                    </div>
                </div>
            </footer>
        </div>
    )
}

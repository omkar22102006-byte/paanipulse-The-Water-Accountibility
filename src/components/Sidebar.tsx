import {
  Activity,
  BarChart3,
  Cloud,
  Droplets,
  Gauge,
  Info,
  LogIn,
  LogOut,
  Map as MapIcon,
  MessageSquareWarning,
  ScanSearch,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { ASSET_IMAGES, DATASET_DISCLOSURE } from '../data/municipalData';
import type { PageId } from '../types/water';
import { BrandMark } from './BrandMark';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  openReportsCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenMethodology: () => void;
  authUser: { displayName: string | null; email: string | null; photoURL: string | null } | null;
  cloudSynced: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: PageId; label: string; icon: typeof Activity }[] = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'intelligence', label: 'Water Intelligence', icon: ScanSearch },
  { id: 'map', label: 'Network Map', icon: MapIcon },
  { id: 'quality', label: 'Water Quality', icon: Droplets },
  { id: 'distribution', label: 'Distribution & Tanks', icon: Gauge },
  { id: 'reports', label: 'Citizen Reports', icon: MessageSquareWarning },
  { id: 'forecast', label: 'Analytics & Forecast', icon: BarChart3 },
];

export function Sidebar({
  activePage,
  onNavigate,
  openReportsCount,
  mobileOpen,
  onCloseMobile,
  onOpenMethodology,
  authUser,
  cloudSynced,
  onSignIn,
  onSignOut,
}: SidebarProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleSelect = (id: PageId) => {
    onNavigate(id);
    onCloseMobile();
  };

  const displayName = authUser?.displayName || 'Meera Kulkarni';
  const subtitle = authUser
    ? cloudSynced
      ? 'Cloud Synced · Firestore'
      : authUser.email || 'Signed in'
    : 'Local Preview Mode';

  const avatarSrc = authUser?.photoURL || ASSET_IMAGES.operatorAvatar;
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const content = (
    <div className="flex flex-col h-full bg-[#071120] hairline-r select-none">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between h-16 px-5 hairline-b shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="flex items-center gap-3 text-left focus-visible:outline-none rounded-md"
        >
          <BrandMark size={28} />
          <span
            className="text-[16px] font-bold tracking-[0.06em] text-[#F0F6FC] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            PAANIPULSE
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md text-[#94A9C3] hover:text-[#F0F6FC] hover:bg-[#11243E]"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activePage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelect(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#112945] text-[#67E8F9]'
                  : 'text-[#9FB4CC] hover:text-[#F0F6FC] hover:bg-[#0D1E34]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#22D3EE]' : 'text-[#6B829E]'}`}
                  aria-hidden="true"
                />
                <span className="truncate">{label}</span>
              </span>
              {id === 'reports' && openReportsCount > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-[#FBBF24]">
                  {openReportsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Honest Data Disclosure Block */}
      <div className="px-4 pb-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenMethodology();
          }}
          className="w-full text-left p-3.5 rounded-lg bg-[#0B192D] border border-[#22D3EE]/18 hover:border-[#22D3EE]/40 transition-colors duration-150"
        >
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[#67E8F9]">
            <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Simulated Reference Data</span>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#8CA3BD]">
            {DATASET_DISCLOSURE.basinName}. Not connected to live utility sensors.
          </p>
          <span className="mt-2 inline-block text-[11.5px] font-medium text-[#22D3EE] hover:underline">
            View methodology
          </span>
        </button>
      </div>

      {/* Cloud Auth & Operator Footer */}
      <div className="px-4 py-3.5 hairline-t shrink-0 space-y-2.5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full overflow-hidden bg-[#132642] border border-[#38BDF8]/20 shrink-0 flex items-center justify-center">
            {!avatarFailed ? (
              <img
                src={avatarSrc}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs font-semibold text-[#67E8F9]">{initials}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium text-[#F0F6FC] truncate">
              {displayName}
            </div>
            <div className="text-[11px] text-[#6B829E] truncate flex items-center gap-1">
              {authUser && cloudSynced && (
                <Cloud className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{subtitle}</span>
            </div>
          </div>
        </div>

        {authUser ? (
          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#0D1E34] hover:bg-[#142D4B] border border-[#94C5E8]/14 text-xs font-medium text-[#C8D7E8] transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#112A46] hover:bg-[#173B62] border border-[#22D3EE]/30 text-xs font-medium text-[#67E8F9] transition-colors whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign in to sync</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-[248px] z-30">
        {content}
      </aside>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#030811]/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[272px] max-w-[85vw] h-full z-10 shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}

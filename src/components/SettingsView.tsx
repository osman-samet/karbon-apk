import React, { useRef, useState } from 'react';
import {
  Bell,
  Camera,
  Download,
  Moon,
  Palette,
  RotateCcw,
  Sparkles,
  Sun,
  Upload,
  User,
  Wallet,
} from 'lucide-react';
import type {
  AppTab,
  KarbonAccent,
  KarbonSettings,
  KarbonStoreData,
} from '../types/karbon';
import { exportBackupJson, parseBackupJson } from '../services/storage';
import { PWAInstallButton } from './PWAInstallButton';
import karbonEmblem from '../assets/images/karbon_emblem_1797029363973.jpg';

interface SettingsViewProps {
  data: KarbonStoreData;
  onUpdateSettings: (next: KarbonSettings) => void;
  onRestoreBackup: (restored: KarbonStoreData) => void;
  onResetAllData: () => void;
  onNavigate: (tab: AppTab) => void;
}

const ACCENT_OPTIONS: Array<{ id: KarbonAccent; label: string; dotClass: string }> = [
  { id: 'blue', label: 'Elektrik Mavi', dotClass: 'bg-blue-600' },
  { id: 'cyan', label: 'Buz Camgöbeği', dotClass: 'bg-cyan-500' },
  { id: 'indigo', label: 'Derin İndigo', dotClass: 'bg-indigo-600' },
  { id: 'emerald', label: 'Zümrüt Neon', dotClass: 'bg-emerald-500' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  data,
  onUpdateSettings,
  onRestoreBackup,
  onResetAllData,
  onNavigate,
}) => {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const settings = data.settings;
  const avatarSrc = settings.userAvatarDataUrl || karbonEmblem;

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const compressed = canvas.toDataURL('image/jpeg', 0.85);
        onUpdateSettings({ ...settings, userAvatarDataUrl: compressed });
        setFeedback({ type: 'ok', text: 'Profil fotoğrafın cihazına kaydedildi.' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleExport = () => {
    const json = exportBackupJson(data);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `karbon-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback({ type: 'ok', text: 'Yedek dosyası cihazınıza indirildi.' });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseBackupJson(text);
      onRestoreBackup(restored);
      setFeedback({
        type: 'ok',
        text: 'Yedek başarıyla geri yüklendi ve bildirimler yeniden zamanlandı.',
      });
    } catch {
      setFeedback({
        type: 'err',
        text: 'Geçersiz yedek dosyası seçildi.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Profil & Ayarlar
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Kullanıcı kişiselleştirme, tema, vurgu rengi ve yerel yedekleme
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* User Personalization Card */}
      <section className="karbon-glass-hero space-y-5 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-sky-400/35 shadow-lg shadow-blue-950/30">
              <img
                src={avatarSrc}
                alt={settings.userName || 'Kullanıcı'}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Kullanıcı Kişiselleştirme
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Avatar fotoğrafı, isim ve kişisel sloganını belirle
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Fotoğraf Seç
                </button>
                {settings.userAvatarDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, userAvatarDataUrl: undefined })
                    }
                    className="inline-flex min-h-[38px] items-center rounded-xl border border-slate-300 bg-white/70 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    Karbon Amblemi
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <User className="h-3.5 w-3.5 text-blue-500 dark:text-sky-400" />
              Görünen İsim
            </label>
            <input
              type="text"
              value={settings.userName}
              onChange={(e) =>
                onUpdateSettings({ ...settings, userName: e.target.value })
              }
              placeholder="Adın veya takma adın"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-blue-500 dark:text-sky-400" />
              Kişisel Alt Başlık / Motto
            </label>
            <input
              type="text"
              value={settings.userBio}
              onChange={(e) =>
                onUpdateSettings({ ...settings, userBio: e.target.value })
              }
              placeholder="Örn: Hedef odaklı günlük plan"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Accent Color Selector */}
        <div className="border-t border-slate-200/70 pt-4 dark:border-slate-800">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <Palette className="h-3.5 w-3.5 text-blue-500 dark:text-sky-400" />
            Neon Vurgu Rengi
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {ACCENT_OPTIONS.map((opt) => {
              const selected = settings.accentColor === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, accentColor: opt.id })}
                  className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 text-xs font-semibold transition ${
                    selected
                      ? 'border-blue-500 bg-blue-500/12 text-slate-900 dark:text-white'
                      : 'border-slate-200 bg-white/60 text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300'
                  }`}
                >
                  <span className={`h-3.5 w-3.5 shrink-0 rounded-full ${opt.dotClass}`} />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Theme & Currency */}
      <section className="karbon-glass space-y-5 rounded-3xl p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Wallet className="h-3.5 w-3.5 text-blue-500 dark:text-sky-400" />
              Para Birimi
            </label>
            <select
              value={settings.currency}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  currency: e.target.value as KarbonSettings['currency'],
                })
              }
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="TRY">Türk Lirası (₺)</option>
              <option value="USD">ABD Doları ($)</option>
              <option value="EUR">Euro (€)</option>
            </select>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white/50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/50">
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Görünüm Teması
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Koyu / Açık mod
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  settings.theme === 'dark'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Koyu
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  settings.theme === 'light'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Açık
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white/70 px-4 text-xs font-semibold text-slate-800 hover:border-blue-500/40 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
          >
            <Bell className="h-4 w-4 text-blue-500 dark:text-sky-400" />
            Bildirim Ayarlarını Aç
          </button>

          <PWAInstallButton />
        </div>
      </section>

      {/* Data Backup & Restore */}
      <section className="karbon-glass space-y-4 rounded-3xl p-5">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Veri Yedekleme ve Geri Yükleme
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Tüm verilerin cihazında çevrimdışı saklanır. İstediğin zaman JSON yedeği alabilirsin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <Download className="h-4 w-4" />
            Yedeği İndir (JSON)
          </button>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white/70 px-4 text-xs font-semibold text-slate-800 hover:border-blue-500/40 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
          >
            <Upload className="h-4 w-4" />
            Yedekten Geri Yükle
          </button>
        </div>

        <div className="border-t border-slate-200/70 pt-4 dark:border-slate-800">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 text-xs font-semibold text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
            >
              <RotateCcw className="h-4 w-4" />
              Tüm Verileri Sıfırla
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5">
              <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                Tüm kayıtlı veriler silinecek. Emin misin?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAllData();
                    setConfirmReset(false);
                    setFeedback({ type: 'ok', text: 'Tüm yerel veriler sıfırlandı.' });
                  }}
                  className="min-h-[38px] rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Evet, Sıfırla
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  Vazgeç
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

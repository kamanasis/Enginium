import React, { useEffect, useState } from 'react';
import { AlertOctagon, Bell, HelpCircle, MapPin, PhoneCall, Settings } from 'lucide-react';
import { isLocalStorageAvailable, loadPreferences, savePreferences } from '../utils/storage';
import './ToolViews.css';

const PROFILE_STRINGS = {
  english: {
    eyebrow: 'Profile',
    title: 'Preferences and support',
    subtitle: 'Local preferences and roadside dial shortcuts.',
    bannerTitle: 'Local browser preferences',
    bannerCopy:
      'Measurement units (km / mi) sync across Dashboard, Garage, and Service History. Language labels update this settings view only; technical vehicle manuals remain in English. Cloud account sync, push alerts, GPS sharing, and OBD-II telemetry are not connected.',
    unitsLabel: 'Measurement units',
    unitsSub: 'Synced across dashboard, odometer & service logs.',
    langLabel: 'Interface language (partial)',
    langSub: 'Translates settings labels below; technical catalogues stay English.',
    notifLabel: 'In-app service reminders',
    notifSubOn: 'User-configured reminders are enabled locally.',
    notifSubOff: 'User-configured reminders are muted.',
    sosTitle: 'Roadside help',
    sosDesc: 'Open the safety-first checklist or launch your device phone dialer. Dialing links do not automatically contact emergency dispatch.',
    sosBtn: 'Open SOS mode',
    systemHeading: 'System availability',
  },
  hindi: {
    eyebrow: 'प्रोफ़ाइल',
    title: 'पसंद और सहायता',
    subtitle: 'स्थानीय ब्राउज़र सेटिंग्स और सड़क सहायता त्वरित लिंक।',
    bannerTitle: 'स्थानीय ब्राउज़र सेटिंग्स',
    bannerCopy:
      'दूरी इकाइयाँ (km / mi) डैशबोर्ड, गैराज और सर्विस लॉग में लागू होती हैं। भाषा चयन केवल इस सेटिंग्स स्क्रीन को बदलता है; तकनीकी मैनुअल अंग्रेज़ी में हैं। क्लाउड सिंक, जीपीएस और OBD-II कनेक्टेड नहीं हैं।',
    unitsLabel: 'माप इकाइयाँ (Units)',
    unitsSub: 'डैशबोर्ड, ओडोमीटर और सर्विस लॉग में लागू।',
    langLabel: 'भाषा (आंशिक अनुवाद)',
    langSub: 'केवल सेटिंग्स लेबल बदलते हैं; वाहन मैनुअल अंग्रेज़ी में रहते हैं।',
    notifLabel: 'ऐप रिमाइंडर संकेत',
    notifSubOn: 'उपयोगकर्ता रिमाइंडर स्थानीय रूप से चालू हैं।',
    notifSubOff: 'उपयोगकर्ता रिमाइंडर बंद हैं।',
    sosTitle: 'आपातकालीन सहायता (SOS)',
    sosDesc: 'सुरक्षा चेकलिस्ट खोलें या फ़ोन डायलर से सहायता नंबर कॉल करें।',
    sosBtn: 'SOS चेकलिस्ट खोलें',
    systemHeading: 'सिस्टम स्थिति',
  },
  bengali: {
    eyebrow: 'প্রোফাইল',
    title: 'পছন্দ এবং সহায়তা',
    subtitle: 'লোকাল ব্রাউজার সেটিংস এবং জরুরি হেল্পলাইন শর্টকাট।',
    bannerTitle: 'লোকাল ব্রাউজার সেটিংস',
    bannerCopy:
      'দূরত্বের একক (km / mi) ড্যাশবোর্ড, গ্যারেজ ও সার্ভিস লগে প্রয়োগ হয়। ভাষা নির্বাচন শুধু এই সেটিংস অংশে কাজ করে; গাড়ির ম্যানুয়াল ইংরেজিতেই থাকবে। ক্লাউড সিঙ্ক, জিপিএস ও OBD-II সংযুক্ত নয়।',
    unitsLabel: 'পরিমাপের একক (Units)',
    unitsSub: 'ড্যাশবোর্ড, ওডোমিটার ও সার্ভিস লগে প্রযোজ্য।',
    langLabel: 'ভাষা (আংশিক অনুবাদ)',
    langSub: 'শুধুমাত্র সেটিংস লেবেল পরিবর্তিত হয়; গাড়ির তথ্য ইংরেজিতে থাকে।',
    notifLabel: 'সার্ভিস রিমাইন্ডার',
    notifSubOn: 'লোকাল রিমাইন্ডার সক্রিয় আছে।',
    notifSubOff: 'লোকাল রিমাইন্ডার বন্ধ আছে।',
    sosTitle: 'রাস্তার জরুরি সহায়তা (SOS)',
    sosDesc: 'নিরাপত্তা চেকলিস্ট দেখুন অথবা ফোনের ডায়ালার থেকে কল করুন।',
    sosBtn: 'SOS মোড খুলুন',
    systemHeading: 'সিস্টেম তথ্য',
  },
};

export default function ProfileView({
  preferences,
  onUpdatePreferences,
  onTriggerEmergency,
}) {
  const [internalPrefs, setInternalPrefs] = useState(() => loadPreferences());
  const isControlled = Boolean(preferences && typeof onUpdatePreferences === 'function');
  const activePrefs = isControlled ? preferences : internalPrefs;

  useEffect(() => {
    if (!isControlled) {
      savePreferences(internalPrefs);
    }
  }, [isControlled, internalPrefs]);

  const updatePref = (patch) => {
    if (isControlled) {
      onUpdatePreferences(patch);
    } else {
      setInternalPrefs((prev) => ({ ...prev, ...patch }));
    }
  };

  const t = PROFILE_STRINGS[activePrefs.language] || PROFILE_STRINGS.english;

  return (
    <main className="tool-view">
      <div className="tool-page">
        <header className="tool-header">
          <div>
            <span className="ui-eyebrow">{t.eyebrow}</span>
            <h1 className="ui-title">{t.title}</h1>
            <p className="ui-muted">{t.subtitle}</p>
          </div>
        </header>

        <div className="tool-notice" role="note">
          <Settings size={19} aria-hidden="true" />
          <div>
            <strong>{t.bannerTitle}</strong> {t.bannerCopy}
          </div>
        </div>

        {!isLocalStorageAvailable() && (
          <div className="tool-notice" role="alert" style={{ marginTop: '12px' }}>
            <AlertOctagon size={19} aria-hidden="true" />
            <div>
              <strong>Browser storage blocked</strong> Local browser storage is disabled or full. Changes apply for the current session only and will not persist after reload.
            </div>
          </div>
        )}

        <div className="profile-grid">
          <div className="ui-stack">
            <section className="ui-card">
              <div className="profile-identity">
                <div className="profile-avatar" aria-hidden="true">KA</div>
                <div>
                  <span className="ui-eyebrow">Enginium local profile</span>
                  <h2>Kamanasis</h2>
                  <p className="ui-muted">Browser-only session · no cloud account</p>
                </div>
              </div>
            </section>

            <section className="ui-card sos-card">
              <span className="ui-eyebrow">Roadside shortcut</span>
              <h2 className="ui-title">{t.sosTitle}</h2>
              <p className="ui-muted">{t.sosDesc}</p>
              <button
                type="button"
                className="ui-btn ui-btn-primary sos-primary"
                onClick={() => onTriggerEmergency?.()}
              >
                <AlertOctagon size={16} aria-hidden="true" /> {t.sosBtn}
              </button>
              <div className="sos-actions">
                <a className="ui-btn" href="tel:1033">
                  <PhoneCall size={16} aria-hidden="true" /> National Highway 1033
                </a>
                <a className="ui-btn" href="tel:112">
                  <PhoneCall size={16} aria-hidden="true" /> Emergency 112
                </a>
              </div>
              <p className="ui-muted" style={{ fontSize: '0.78rem', marginTop: '8px' }}>
                <MapPin size={13} aria-hidden="true" style={{ display: 'inline', marginRight: '4px' }} />
                Live GPS sharing &amp; automatic crash detection are unavailable in this frontend app.
              </p>
            </section>
          </div>

          <div className="ui-stack">
            <section className="ui-card">
              <div className="tool-inline profile-section-heading">
                <Settings size={18} aria-hidden="true" />
                <div>
                  <span className="ui-eyebrow">Preferences</span>
                  <strong>Active workspace settings</strong>
                </div>
              </div>
              <div className="preference-list">
                <div className="preference-row">
                  <div className="preference-copy">
                    <strong>{t.unitsLabel}</strong>
                    <span>{t.unitsSub}</span>
                  </div>
                  <div className="preference-control tool-inline" role="group" aria-label="Measurement units">
                    <button
                      type="button"
                      className={`ui-btn ${activePrefs.units === 'metric' ? 'ui-btn-primary' : ''}`}
                      aria-pressed={activePrefs.units === 'metric'}
                      onClick={() => updatePref({ units: 'metric' })}
                    >
                      Metric (km)
                    </button>
                    <button
                      type="button"
                      className={`ui-btn ${activePrefs.units === 'imperial' ? 'ui-btn-primary' : ''}`}
                      aria-pressed={activePrefs.units === 'imperial'}
                      onClick={() => updatePref({ units: 'imperial' })}
                    >
                      Imperial (mi)
                    </button>
                  </div>
                </div>
                <div className="preference-row">
                  <div className="preference-copy">
                    <strong>{t.langLabel}</strong>
                    <span>{t.langSub}</span>
                  </div>
                  <div className="preference-control">
                    <label className="profile-visually-hidden" htmlFor="profile-language">
                      Language preference
                    </label>
                    <select
                      id="profile-language"
                      value={activePrefs.language}
                      onChange={(event) => updatePref({ language: event.target.value })}
                    >
                      <option value="english">English</option>
                      <option value="hindi">हिन्दी (Hindi)</option>
                      <option value="bengali">বাংলা (Bengali)</option>
                    </select>
                  </div>
                </div>
                <div className="preference-row">
                  <div className="preference-copy">
                    <strong>{t.notifLabel}</strong>
                    <span>{activePrefs.notifications ? t.notifSubOn : t.notifSubOff}</span>
                  </div>
                  <button
                    type="button"
                    className={`toggle ${activePrefs.notifications ? 'is-on' : ''}`}
                    aria-label="Toggle reminder notifications"
                    aria-pressed={activePrefs.notifications}
                    onClick={() => updatePref({ notifications: !activePrefs.notifications })}
                  >
                    <span />
                  </button>
                </div>
              </div>
            </section>

            <section className="ui-card">
              <div className="tool-inline profile-section-heading">
                <Bell size={18} aria-hidden="true" />
                <div>
                  <span className="ui-eyebrow">{t.systemHeading}</span>
                  <strong>Capabilities &amp; storage</strong>
                </div>
              </div>
              <div className="support-list">
                <div className="support-row"><span>Settings &amp; log storage</span><strong>Local browser localStorage only</strong></div>
                <div className="support-row"><span>Cloud sync &amp; push alerts</span><strong>Unavailable (offline frontend)</strong></div>
                <div className="support-row"><span>OBD-II / Bluetooth telemetry</span><strong>Not connected</strong></div>
                <div className="support-row"><span>GPS / Crash detection</span><strong>Unavailable</strong></div>
                <div className="support-row"><span>Vehicle catalogue</span><strong>6 offline 2-wheeler datasets</strong></div>
                <div className="support-row"><span><HelpCircle size={14} aria-hidden="true" /> App version</span><strong>ENGINIUM-1.0.0-MVP</strong></div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}

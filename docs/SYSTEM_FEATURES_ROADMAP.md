# Roxy Snooker Club — System Features Roadmap & Architecture Notes
**Owner**: Bilal Ahmad  
**System**: Roxy Snooker Club Management System (v34.0)

---

## 1. Staff Past Date Session & Counter Lock
- **Requirement**: Staff must not be able to start sessions, record frames, or modify bills for past dates.
- **Behavior**:
  - Staff selecting a past date on the counter sees **Read-Only Audit Mode**.
  - "Start Session" and "Quick Bill" actions are disabled on past dates for staff with an interactive alert: *"Past Date Locked: Please switch to Today to record live sessions."*
  - Admin retains full permission to view, edit, or adjust any date.

---

## 2. Itemized Customer Udhaar Ledger (کھاتہ تفصیلات)
- **Requirement**: Full audit trail of each Udhaar transaction:
  - Exact date & time.
  - Type: Udhaar (نئے بقایا جات) vs Wasooli (وصولی).
  - Itemized purchase breakdown:
    - Tables played (e.g. Table 1: 2x Single, 1x Double, Table 3: 45m Century).
    - Canteen items ordered (e.g. 2x Sting, 1x Capistan).
    - Total Grand Bill vs Cash Paid vs Remaining Udhaar Balance.
  - Payment method & Proof Screenshot (for online Wasooli transfers).
  - Staff attendant name.

---

## 3. PWA (Progressive Web App) Native App Installation
- **Requirement**: Installable as a standalone app on Mobile (Android & iOS) and Desktop (Windows & Mac).
- **Architecture**:
  - `manifest.json`: Club logo icons (192x192, 512x512), dark pitch-black theme `#000000`, neon accents, `display: standalone`.
  - `sw.js` (Service Worker): Fast asset caching, offline resiliency, instant load times.
  - Browser install prompt banner: "Install Roxy App".

---

## 4. Admin Audit Log & Soft Delete System
- **Requirement**: Safe recovery and complete activity history for Owner Bilal Ahmad.
- **Architecture**:
  - Soft Deletes (`is_deleted = 1`): Deleted bills or sales move to Admin Recycle Bin rather than hard SQL deletion.
  - Audit Trail Table (`audit_log`):
    - `user_id`, `user_name`, `action` (EDIT / DELETE / LOGIN / WASOOLI).
    - `old_values` vs `new_values`.
    - `created_at` timestamp.
  - Admin Dashboard tab to view live staff activity stream with 1-click **Restore** button.

---

## 5. Cloud Database Sync (Cloudflare D1 / Turso)
- **Requirement**: Permanent cloud persistence on Vercel with zero data loss across redeployments or cold restarts.
- **Status**: Dual-mode engine pre-built in `server/db/client.js`.

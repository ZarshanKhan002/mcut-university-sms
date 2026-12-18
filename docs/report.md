# MCUT University – Cloud-Based Student Management System
## Project Report

---

### 1. Introduction

The MCUT University – Cloud-Based Student Management System is a centralized web application designed to digitize and automate university administration, academic records, attendance, examinations, results, and fee management. The system serves three distinct user roles: Administrators, Teachers, and Students. It replaces manual paper-based workflows with a secure, responsive, and cloud-hosted platform built on free and open-source technologies.

---

### 2. Problem Statement

MCUT University currently manages student records, attendance, grades, and fee collections manually or using disconnected spreadsheets. This leads to:

- Data duplication and inconsistency
- Slow record retrieval
- Difficulty generating accurate reports
- Risk of unauthorized access to sensitive student information
- Lost or damaged physical records
- Inefficient communication of results and fee notices

A unified cloud-based platform is required to solve these problems while remaining accessible to staff and students through a standard web browser.

---

### 3. Objectives

1. Design and develop a centralized, secure, and responsive university management web application.
2. Provide role-based dashboards and permissions for Administrators, Teachers, and Students.
3. Automate registration number generation, marks validation, grade calculation, and fee status tracking.
4. Enable teachers to manage assigned courses, attendance, examinations, and results.
5. Allow students to view their own academic records, attendance percentage, published results, and fee invoices.
6. Enforce security at the database level using Row Level Security.
7. Generate reports with CSV export and printable layouts.
8. Deploy the system using zero-cost cloud services (GitHub Pages + Supabase).

---

### 4. Scope

**In Scope:**
- Authentication and Role-Based Access Control
- Department, Academic Term, Teacher, Course, Course Offering management
- Student registration with auto-generated registration numbers
- Student ID card with QR verification
- Course enrollment with duplicate prevention
- Daily attendance tracking with statuses (present, absent, late, excused)
- Examination creation, marks entry, grade calculation, result publishing
- Fee structures, invoices, partial payments, receipts
- In-app notifications
- Audit logging (append-only)
- Reports with CSV export and print-to-PDF
- University settings (name, logo, grading scale, fee currency)
- User profile and photo upload

**Out of Scope:**
- Online banking/payment gateway integration
- SMS/Email/Push notification delivery
- Native mobile applications
- Multi-university or multi-tenant architecture
- Server-side code execution (frontend is static on GitHub Pages)

---

### 5. Functional Requirements

| ID | Requirement |
|---|---|
| FR-01 | System shall authenticate users via Supabase Auth |
| FR-02 | System shall assign each profile one role: admin, teacher, student |
| FR-03 | Admin shall CRUD departments, academic terms, courses, offerings |
| FR-04 | Admin shall create students with auto-generated unique registration numbers |
| FR-05 | Admin shall create teachers with auto-generated employee numbers |
| FR-06 | Admin shall enroll students in course offerings with duplicate prevention |
| FR-07 | Teachers shall mark attendance per enrollment per date |
| FR-08 | Teachers shall create examinations for assigned offerings |
| FR-09 | System shall validate marks do not exceed max_marks |
| FR-10 | Results become visible to students only when published |
| FR-11 | Admin shall create fee invoices and record partial payments |
| FR-12 | Invoice status auto-updates to unpaid / partially_paid / paid |
| FR-13 | Users shall receive in-app notifications with read/unread status |
| FR-14 | System shall append activity logs for sensitive operations |
| FR-15 | Reports shall be exportable as CSV and printable as PDF |
| FR-16 | Students shall have printable ID cards with QR codes |
| FR-17 | Admin shall configure university name, logo, grading scale, fee currency |

---

### 6. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Security | RLS enabled on every exposed table |
| NFR-02 | Security | Students cannot modify roles, marks, attendance, or fees |
| NFR-03 | Security | Activity logs are append-only (no UPDATE/DELETE) |
| NFR-04 | Performance | Indexed lookups on reg #, employee #, course code, FK columns |
| NFR-05 | Usability | Responsive at 360px, 768px, 1024px, 1440px |
| NFR-06 | Usability | Loading, empty, success, and error states on all actions |
| NFR-07 | Reliability | Financial calculations in DB triggers, not client |
| NFR-08 | Maintainability | ES Modules, modular JS files, consistent CSS design tokens |
| NFR-09 | Compatibility | Chrome, Firefox on Ubuntu; Chrome on Android |
| NFR-10 | Cost | Zero budget using Supabase + GitHub Pages free tiers |
| NFR-11 | Accessibility | Semantic HTML, focus indicators, sufficient contrast |
| NFR-12 | Auditability | All sensitive mutations logged with actor, action, timestamp |

---

### 7. Methodology

The project followed a **phase-based incremental methodology**:

1. Architecture design (ER, RLS, UI/UX system)
2. Phase 1: Auth + foundation
3. Phase 2: University structure (departments, terms, courses, teachers)
4. Phase 3: Student management + enrollment + ID card
5. Phase 4: Attendance, examinations, results
6. Phase 5: Fees, notifications, activity logs, reports
7. Phase 6: Dashboards, settings, profile, polish
8. Testing and deployment

Each phase had a **defined exit criterion** verified by manual tests before moving forward.

---

### 8. System Architecture
┌─────────────────────────────────────┐
│ Frontend (GitHub Pages) │
│ - HTML5, CSS3, Vanilla JS (ESM) │
│ - Supabase JS Client v2 │
└─────────────────┬───────────────────┘
│ HTTPS (anon key)
▼
┌─────────────────────────────────────┐
│ Supabase Cloud Platform │
│ - PostgreSQL (public schema) │
│ - Row Level Security (RLS) │
│ - Auth (email + password + JWT) │
│ - Storage (photos, branding) │
│ - PostgREST API │
│ - Triggers and Functions (SQL) │
└─────────────────────────────────────┘


---

### 9. Tools and Technologies

| Layer | Technology | Notes |
|---|---|---|
| Frontend | HTML5, CSS3, Vanilla JS ES6+ | Modular ES modules |
| Backend | Supabase | Auth, DB, Storage, API |
| Database | PostgreSQL | UUID PKs, JSONB, triggers, RLS |
| Hosting | GitHub Pages | Static frontend |
| Local Dev | Ubuntu Linux + VS Code | Live Server (Python HTTP) |
| Version Control | Git + GitHub | Deployed from `main` branch |
| Fonts | Inter, Plus Jakarta Sans | CDN-loaded |
| QR Code | api.qrserver.com | Free QR generation for ID card |

---

### 10. Database Design

**Tables (17 total):**

1. `profiles`
2. `students`
3. `teachers`
4. `departments`
5. `academic_terms`
6. `courses`
7. `course_offerings`
8. `enrollments`
9. `attendance`
10. `examinations`
11. `results`
12. `fee_structures`
13. `fee_invoices`
14. `fee_payments`
15. `notifications`
16. `activity_logs`
17. `university_settings`

**Key design decisions:**
- UUID primary keys throughout
- Sequence-based auto-number generation in DB (not JS)
- Unique constraints for duplicates (attendance per enrollment+date, result per exam+student, enrollment per student+offering)
- `NUMERIC(12,2)` for all financial amounts
- Invoice status recomputed via trigger on payment changes
- Append-only `activity_logs` (no UPDATE/DELETE policy)
- Registration number format: `MCUT-YYYY-NNNNNN`
- Employee number format: `MCUT-T-NNNN`
- Invoice number format: `INV-YYYY-NNNNNN`

---

### 11. UI/UX Design

**Design system:**
- Primary Navy: `#14213D`
- Secondary Navy: `#1B2A4A`
- Primary Blue: `#2563EB`
- Accent Blue: `#38BDF8`
- Background: `#F4F7FC`
- Text: `#172033` / `#64748B`
- Semantic: Success `#16A34A`, Warning `#F59E0B`, Danger `#DC2626`
- Typography: Inter + Plus Jakarta Sans
- Border radius: 6–16px
- Shadows: 3-level elevation system

**Components:** Buttons, inputs, selects, textareas, cards, stat cards, tables, modals, badges, toasts, sidebar, topbar, breadcrumbs, empty states, profile cards, ID cards.

**Responsiveness:** CSS Grid auto-fill, breakpoint at 1024px for sidebar collapse, 640px for mobile padding, 480px for single-column stat cards.

---

### 12. Security Architecture

**Layered security:**
1. Supabase Auth JWT on every request
2. SECURITY DEFINER helper functions (`is_admin()`, `is_teacher()`, `is_student()`, `teacher_owns_offering()`, `current_student_id()`, `current_teacher_id()`)
3. RLS on every table
4. Triggers enforcing invariants (marks ≤ max_marks, single current term, role guard, invoice status)
5. Append-only audit log
6. Storage policies (private `photos`, public-read `branding`)
7. Only publishable/anon key in frontend

**Verified security properties:**
- Students cannot UPDATE own role (trigger blocks)
- Students cannot read other students' fees, attendance, or results
- Teachers can only access assigned offerings
- Non-admin cannot read activity logs
- No service_role key is present anywhere in the codebase

---

### 13. Implementation

Implemented across 6 phases:

- **Phase 1:** Auth, profiles, 3 dashboards
- **Phase 2:** Departments, terms, teachers, courses, offerings
- **Phase 3:** Students, reg # auto-gen, enrollments, ID card
- **Phase 4:** Attendance, examinations, results, publish flow
- **Phase 5:** Fees, notifications, activity logs, reports
- **Phase 6:** Dashboards with real data, settings, profile, polish, print CSS

---

### 14. Testing

Tested with **three real accounts** (admin@mcut.edu.pk, ali@mcut.edu.pk, sara@mcut.edu.pk):

| Test | Result |
|---|---|
| Login/logout (all roles) | ✅ Pass |
| Role-based navigation | ✅ Pass |
| Unauthorized direct URL access | ✅ Pass (redirected) |
| Student creation + reg # auto-gen | ✅ Pass |
| Reg # uniqueness (concurrent) | ✅ Pass (unique constraint) |
| Teacher employee # auto-gen | ✅ Pass |
| Enrollment duplicate prevention | ✅ Pass (unique constraint) |
| Attendance upsert (one per date) | ✅ Pass |
| Marks validation (>max rejected) | ✅ Pass (trigger exception) |
| Result publish visibility | ✅ Pass (RLS enforced) |
| Partial payment status change | ✅ Pass (trigger recompute) |
| Invoice balance correctness | ✅ Pass |
| Notification permissions | ✅ Pass |
| Activity log immutability | ✅ Pass |
| CSV export | ✅ Pass |
| Print-to-PDF (ID card, receipts, reports) | ✅ Pass |
| Profile photo upload | ✅ Pass |
| University logo upload (1 MB) | ✅ Pass |
| RLS escalation attempt (student → admin) | ✅ Blocked |
| Mobile responsiveness | ✅ Pass |

---

### 15. Challenges and Solutions

| Challenge | Solution |
|---|---|
| Supabase 2026 removed default GRANTs on SQL-created tables | Explicit `grant ... to authenticated` on every table |
| Circular FK between teachers and departments caused ambiguous selects | Disambiguated with `!teachers_department_id_fkey` syntax |
| Role guard trigger blocked admin self-promotion from SQL Editor | Temporarily disabled trigger during seed; re-enabled immediately |
| `offering_id: undefined` UUID error in exam edit | Guarded with `isUuid()` and split create/update paths |
| Browser session cache kept showing old role | Clear localStorage + hard refresh; incognito for isolated tests |
| Attendance upsert conflicts | Used `upsert` with `onConflict: 'enrollment_id,date'` |

---

### 16. Results and Discussion

The final system implements all functional requirements from the SRS. The three-role dashboard model works with real data. All security-critical operations are enforced at the database level, not the UI level. The interface follows the MCUT University branding consistently across all pages.

Key achievements:
- Working, secure multi-role system
- Real database operations with proper relational integrity
- Automatic number generation
- Auto-recalculated invoice status
- Grade auto-calculation from configurable scale
- Printable ID cards and receipts

---

### 17. Limitations

1. No real-time updates (page reload required for fresh data)
2. No online payment gateway (manual payment recording only)
3. No email/SMS notifications (in-app only)
4. Free-tier Supabase pauses after 1 week of inactivity (must be resumed manually)
5. No PDF generation library — uses browser print-to-PDF
6. No server-side custom logic (GitHub Pages is static)
7. Photos in `photos` bucket require signed URLs (1-hour expiry, refreshed on page load)

---

### 18. Future Enhancements

- Supabase Realtime subscriptions for live notifications and attendance
- Email integration via Supabase Edge Functions
- Payment gateway integration (Stripe / local gateways)
- Timetable / class schedule module
- Bulk student import from CSV
- Advanced analytics (charts via Chart.js)
- Multi-language support (Urdu + English)
- Parent portal role
- Mobile PWA (offline support)

---

### 19. Conclusion

The MCUT University Cloud-Based Student Management System successfully digitizes the core academic and administrative workflows required by the university. Built entirely with free and open-source technologies, the system achieves the project objectives: secure role-based access, real database operations, automated academic and financial logic, and comprehensive reporting. Database-level security via Row Level Security ensures sensitive data cannot be accessed or modified by unauthorized users, even if the frontend is bypassed. The system is deployable on GitHub Pages + Supabase free tiers at zero cost and is maintainable by a beginner developer using Ubuntu and VS Code.

---

### 20. References

- Supabase Documentation — https://supabase.com/docs
- PostgreSQL Documentation — https://www.postgresql.org/docs/
- MDN Web Docs (HTML, CSS, JavaScript) — https://developer.mozilla.org/
- GitHub Pages Documentation — https://docs.github.com/en/pages
- Row Level Security Guide (Supabase) — https://supabase.com/docs/guides/auth/row-level-security
- Inter Font — https://fonts.google.com/specimen/Inter
- Plus Jakarta Sans — https://fonts.google.com/specimen/Plus+Jakarta+Sans

'use strict';
/*
 * Employee Training Record and Resume Tracker: frontend prototype
 * Vanilla JavaScript, organised as Model–View–Controller:
 *
 *   js/core/         shared constants and pure helpers (no DOM state)
 *   js/models/       data, encryption and business rules (Vault, Backend, Store, Employee, Course, Attendance, Report)
 *   js/views/        HTML templates and reusable UI components (no data access)
 *   js/controllers/  routing, UI state, event handling; connect models to views
 *   js/app.js        boots the application
 *
 * The files share one namespace (window.App). Vite loads them in order from src/main.ts and
 * bundles them for the website (npm run dev, npm run build).
 * Where records are kept depends on .env:
 *   - no Supabase settings: encrypted with a password in this browser (js/models/vault.js, js/models/backend.js)
 *   - VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set: in Supabase (src/backend/supabase.ts), shared by the team
 *
 * Data model (one JSON object, encrypted in IndexedDB, or a jsonb row in Supabase):
 *   employees[]   – profile, resume, conferences, certifications, organizations,
 *                   projects, experience (project experience), others, trainings[] (training records)
 *   courses[]     – training courses, each with registered[] employee ids
 *   attendance{}  – attendance[courseId][employeeId] = 'Present' | 'Absent' | 'Late' | 'Excused'
 *   categories[]  – training categories (customisable)
 *
 * Sync rule: an employee marked Present or Late in a course gets exactly one
 * training record with record.courseId === course.id. Absent / Excused /
 * unmarked employees get none. AttendanceModel.syncCourse() enforces this.
 */
window.App = { core: {}, models: {}, views: {}, controllers: {} };

App.core.constants = Object.freeze({
  STORAGE_KEY: 'etrt.data.v1',
  DEFAULT_CATEGORIES: [
    'Technical Training', 'Professional Development', 'Leadership and Management',
    'Communication Skills', 'Safety and Compliance', 'Administrative Training',
    'Software and Technology', 'Personal Development', 'Other'
  ],
  ATT_STATUSES: ['Present', 'Absent', 'Late', 'Excused'],
  ATTENDED: ['Present', 'Late'],
  COURSE_STATUSES: ['Upcoming', 'Ongoing', 'Completed', 'Cancelled'],
  ORG_STATUSES: ['Active', 'Inactive', 'Lapsed', 'Honorary'],
  PROJECT_CATEGORIES: ['Internal Initiative', 'Process Improvement', 'Research', 'Innovation', 'Passion Project', 'Community Engagement', 'Other'],
  OTHER_CATEGORIES: ['Hobby', 'Personal Interest', 'Relevant Skill', 'Personal Development', 'Other'],
  SKILL_TYPES: ['Technical', 'Professional', 'Other Competency'],
  SKILL_LEVELS: ['Beginner', 'Intermediate', 'Advanced', 'Expert'],
  /** The Others category that shows the resume's Relevant Skills (one shared list). */
  SKILL_CATEGORY: 'Relevant Skill',
  PAGE_SIZE: 60,
  PHOTO_MAX_PX: 480
});

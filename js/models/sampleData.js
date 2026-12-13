/* Model: fictional sample data used on first run and from the Data menu. */
(function (App) {
  'use strict';
  const { DEFAULT_CATEGORIES } = App.core.constants;

  function build() {
    const normEmp = App.models.employee.normalize;
    const normCourse = App.models.course.normalize;
    const E = n => 'sample-emp-' + String(n).padStart(2, '0');
    const people = [
      [1, 'Andrea Villanueva', 'Human Resources Manager', 'Human Resources', 'Regular', '2016-06-13'],
      [2, 'Marco Dela Cruz', 'Senior Software Engineer', 'Information Technology', 'Regular', '2018-03-05'],
      [3, 'Bea Ramos', 'Training Specialist', 'Training and Development', 'Regular', '2019-08-19'],
      [4, 'Joshua Tan', 'Accountant', 'Finance', 'Regular', '2020-01-20'],
      [5, 'Kristine Mendoza', 'Marketing Coordinator', 'Marketing', 'Regular', '2021-02-01'],
      [6, 'Paolo Reyes', 'Operations Supervisor', 'Operations', 'Regular', '2015-11-09'],
      [7, 'Liza Navarro', 'Human Resources Assistant', 'Human Resources', 'Probationary', '2026-07-01'],
      [8, 'Daniel Ocampo', 'IT Support Specialist', 'Information Technology', 'Regular', '2022-05-16'],
      [9, 'Camille Aquino', 'Administrative Officer', 'Administration', 'Regular', '2017-09-25'],
      [10, 'Ramon Bautista', 'Safety Officer', 'Operations', 'Regular', '2019-04-08'],
      [11, 'Trisha Garcia', 'Software Engineer', 'Information Technology', 'Contractual', '2024-01-15'],
      [12, 'Nathan Lim', 'Finance Manager', 'Finance', 'On Leave', '2014-02-17']
    ];
    const D = {
      1: {
        summary: 'People leader with ten years of experience in talent management, employee relations, and HR policy. Builds practical systems that make development visible and fair.',
        objective: 'Strengthen the organization’s competency framework and succession planning.',
        background: 'Led the rollout of the current performance management cycle and the company’s first learning needs analysis.',
        edu: [['Northfield State University', 'Master of Arts', 'Industrial and Organizational Psychology', '2015'], ['Northfield State University', 'Bachelor of Science', 'Psychology', '2010']],
        jobs: [['Brightline Retail Corp. (fictional)', 'HR Generalist', '2011 – 2016', 'Recruitment, onboarding, payroll coordination, and employee relations for 300 staff across five branches.', 'Designed a structured interview guide that cut time-to-hire by about a third.']],
        skills: [['Technical', 'HRIS administration', 'Advanced'], ['Technical', 'Compensation benchmarking', 'Intermediate'], ['Professional', 'Employee relations', 'Expert'], ['Professional', 'Policy writing', 'Advanced'], ['Other Competency', 'Mediation', '']],
        conf: [['Regional HR Leaders Summit', '2025', 'Leadership and Management', 'Panel speaker on hybrid-work policies.'], ['People Analytics Forum', '2024-09', 'Professional Development', '']],
        cert: [['Certified Human Resource Professional', '2019', 'HR Certification Board (fictional)', 'Renewal due 2027.'], ['Workplace Investigation Certificate', '2022-03-10', 'Institute of Labor Practice (fictional)', '']],
        org: [['National HR Practitioners Network', '2016', 'Active', 'Chapter secretary 2024–2026.']],
        proj: [['Competency Framework 2.0', 'Rebuilt the competency matrix for all job families and linked it to training plans.', 'Internal Initiative', 'Project Lead', '2025-02-03', '2025-11-28', 'Completed', 'Defined 42 competencies; adopted by every department.', '']],
        others: [['Hobby', 'Long-distance running', 'Completed two half marathons.', ''], ['Personal Development', 'Leadership book club', 'Facilitates a monthly session for managers.', '2025']],
        manual: [['Strategic HR Management Program', '2018', 'Leadership and Management', 'Completed before joining the training tracker.']]
      },
      2: {
        summary: 'Backend engineer focused on reliable internal systems, data integrations, and mentoring junior developers.',
        objective: 'Grow into a technical lead role for the internal platforms team.',
        background: 'Maintains the payroll integration and the employee self-service portal.',
        edu: [['Eastbay Institute of Technology', 'Bachelor of Science', 'Computer Science', '2017']],
        jobs: [['Pixelworks Studio (fictional)', 'Junior Developer', '2017 – 2018', 'Built REST APIs and automated tests for client web apps.', '']],
        skills: [['Technical', 'Python', 'Expert'], ['Technical', 'PostgreSQL', 'Advanced'], ['Technical', 'Cloud deployment', 'Intermediate'], ['Professional', 'Code review and mentoring', 'Advanced']],
        conf: [['DevCon Philippines Regional Meetup', '2025-07', 'Technical Training', 'Attended sessions on API security.']],
        cert: [['Cloud Practitioner Foundations', '2023', 'CloudLearn Academy (fictional)', ''], ['Secure Coding Essentials', '2025-05-20', 'AppSec Institute (fictional)', '']],
        org: [['Software Engineers Guild (fictional)', '2019', 'Active', '']],
        proj: [['Self-Service Leave Portal', 'Replaced paper leave forms with an internal web portal.', 'Process Improvement', 'Lead Developer', '2024-03-01', '2024-09-15', 'Completed', 'Cut leave processing from three days to same-day approval.', ''],
          ['Open-source scheduling library', 'Personal project for shift scheduling in small clinics.', 'Passion Project', 'Maintainer', '2025-01-10', '', 'In Progress', '', '']],
        others: [['Hobby', 'Chess', '', ''], ['Relevant Skill', 'Technical writing', 'Writes the team’s engineering handbook.', '']],
        manual: []
      },
      3: {
        summary: 'Training specialist who designs blended learning programs and measures their impact on performance.',
        objective: '', background: 'Coordinates the annual training calendar and the onboarding program.',
        edu: [['Southridge College', 'Bachelor of Secondary Education', 'English', '2016']],
        jobs: [['LearnWell Tutorial Center (fictional)', 'Instructional Designer', '2016 – 2019', 'Developed modules and assessments for adult learners.', 'Introduced micro-learning videos for review sessions.']],
        skills: [['Technical', 'E-learning authoring tools', 'Advanced'], ['Professional', 'Facilitation', 'Expert'], ['Professional', 'Training needs analysis', 'Advanced'], ['Other Competency', 'Public speaking', '']],
        conf: [['Learning and Development Conference', '2025-10', 'Professional Development', ''], ['Instructional Design Week', '2024', 'Professional Development', 'Workshop on evaluating training ROI.']],
        cert: [['Certified Training Facilitator', '2021', 'Training Professionals Association (fictional)', '']],
        org: [['Training Professionals Association (fictional)', '2020', 'Active', ''], ['Toastmasters-style Speakers Club (fictional)', '2018', 'Inactive', '']],
        proj: [['New Hire Onboarding Revamp', 'Redesigned the first 30 days of onboarding with buddy assignments and checkpoints.', 'Internal Initiative', 'Program Designer', '2025-06-02', '', 'In Progress', '', 'Pilot with Operations first.']],
        others: [['Personal Interest', 'Podcasting', 'Hosts an internal learning podcast.', ''], ['Personal Development', 'Coaching certification (in progress)', '', '2026']],
        manual: [['Train-the-Trainer Workshop', '2020', 'Professional Development', '']]
      },
      4: {
        summary: 'Accountant handling payables, reconciliations, and monthly close with a focus on accuracy and controls.',
        objective: 'Prepare for the CPA board exam and move into financial analysis.', background: '',
        edu: [['Northfield State University', 'Bachelor of Science', 'Accountancy', '2019']],
        jobs: [['Clearview Accounting Services (fictional)', 'Accounting Assistant', '2019 – 2020', 'Prepared bank reconciliations, vouchers, and supporting schedules for small-business clients.', 'Set up a checklist that reduced month-end adjustments.']],
        skills: [['Technical', 'Spreadsheet modeling', 'Advanced'], ['Technical', 'Accounting software', 'Intermediate'], ['Professional', 'Attention to detail', '']],
        conf: [], cert: [['Bookkeeping NC III (fictional)', '2019', 'Skills Authority (fictional)', '']],
        org: [['Junior Accountants Circle (fictional)', '2020', 'Active', '']],
        proj: [['Month-end Close Checklist', 'Standardized the close checklist and reconciliation templates.', 'Process Improvement', 'Contributor', '2025-01-06', '2025-03-31', 'Completed', 'Close now finishes two days earlier.', '']],
        others: [['Hobby', 'Basketball', '', '']], manual: []
      },
      5: {
        summary: 'Marketing coordinator managing campaigns, content calendars, and brand consistency across channels.',
        objective: '', background: '',
        edu: [['Southridge College', 'Bachelor of Arts', 'Communication', '2020']],
        jobs: [['Kite Media Agency (fictional)', 'Social Media Associate', '2020 – 2021', 'Managed posting schedules and community replies for retail clients.', '']],
        skills: [['Technical', 'Graphic design tools', 'Intermediate'], ['Technical', 'Web analytics', 'Intermediate'], ['Professional', 'Copywriting', 'Advanced']],
        conf: [['Digital Marketing Expo', '2025-03', 'Professional Development', '']],
        cert: [['Content Marketing Fundamentals', '2024', 'MarketSkills Online (fictional)', '']],
        org: [], proj: [['Employer Branding Campaign', 'Careers page refresh and employee story series.', 'Internal Initiative', 'Campaign Coordinator', '2026-01-12', '', 'In Progress', '', '']],
        others: [['Hobby', 'Photography', 'Shoots internal event photos.', '']], manual: []
      },
      6: {
        summary: 'Operations supervisor overseeing daily warehouse operations, shift planning, and safety compliance for 40 staff.',
        objective: '', background: 'Ten years in logistics operations.',
        edu: [['Eastbay Institute of Technology', 'Bachelor of Science', 'Industrial Engineering', '2014']],
        jobs: [['Swiftmove Logistics (fictional)', 'Shift Lead', '2014 – 2015', 'Coordinated loading schedules and inventory counts.', '']],
        skills: [['Technical', 'Lean operations', 'Advanced'], ['Professional', 'Team leadership', 'Advanced'], ['Professional', 'Shift planning', 'Expert']],
        conf: [['Supply Chain Operations Forum', '2024-11', 'Technical Training', '']],
        cert: [['Lean Six Sigma Yellow Belt', '2021', 'Quality Institute (fictional)', '']],
        org: [['Logistics Professionals Society (fictional)', '2017', 'Lapsed', 'Renew membership in 2027.']],
        proj: [['5S Warehouse Program', 'Introduced 5S audits in the main warehouse.', 'Process Improvement', 'Project Lead', '2023-05-01', '2023-12-15', 'Completed', 'Picking errors dropped noticeably after six months.', '']],
        others: [['Hobby', 'Woodworking', '', '']], manual: []
      },
      7: {
        summary: 'HR assistant supporting recruitment, onboarding paperwork, and records management.', objective: 'Build a career in learning and development.', background: '',
        edu: [['Southridge College', 'Bachelor of Science', 'Psychology', '2026']],
        jobs: [['Northfield State University Career Office (fictional)', 'Student Assistant (Internship)', '2025 – 2026', 'Scheduled interviews, encoded applicant records, and prepared onboarding packets.', 'Helped organize two campus job fairs.']], skills: [['Technical', 'Office productivity tools', 'Advanced'], ['Professional', 'Records management', 'Intermediate']],
        conf: [], cert: [], org: [], proj: [],
        others: [['Personal Interest', 'Volunteer tutoring', 'Weekend reading program for children.', '']], manual: []
      },
      8: {
        summary: 'IT support specialist handling device setup, help desk tickets, and user training.', objective: '', background: '',
        edu: [['Eastbay Institute of Technology', 'Diploma', 'Information Technology', '2021']],
        jobs: [['Cornerstone Computers (fictional)', 'Technician', '2021 – 2022', 'Hardware repair and network setup for small offices.', '']],
        skills: [['Technical', 'Network troubleshooting', 'Advanced'], ['Technical', 'Endpoint management', 'Intermediate'], ['Professional', 'Customer service', 'Advanced']],
        conf: [], cert: [['IT Support Fundamentals', '2022', 'TechPath Academy (fictional)', '']],
        org: [], proj: [['Help Desk Knowledge Base', 'Wrote 60 self-help articles for common issues.', 'Internal Initiative', 'Author', '2025-08-04', '', 'In Progress', '', '']],
        others: [['Hobby', 'Building custom keyboards', '', '']], manual: []
      },
      9: {
        summary: 'Administrative officer coordinating procurement, facilities, and document control.', objective: '', background: '',
        edu: [['Northfield State University', 'Bachelor of Science', 'Office Administration', '2016']],
        jobs: [['Metro Builders Supply (fictional)', 'Office Clerk', '2016 – 2017', 'Handled purchase orders, filing, and front-desk coordination.', 'Digitized supplier records into a shared spreadsheet.']], skills: [['Technical', 'Document management systems', 'Advanced'], ['Professional', 'Vendor coordination', 'Advanced']],
        conf: [], cert: [['Records Management Certificate', '2020', 'Archives Institute (fictional)', '']],
        org: [['Office Professionals Association (fictional)', '2018', 'Active', '']], proj: [],
        others: [['Hobby', 'Baking', '', ''], ['Personal Development', 'Spanish lessons', 'Evening classes.', '2026']], manual: []
      },
      10: {
        summary: 'Safety officer responsible for hazard assessments, incident investigation, and safety training.', objective: '', background: '',
        edu: [['Eastbay Institute of Technology', 'Bachelor of Science', 'Environmental Science', '2018']],
        jobs: [['Greenbuild Contractors (fictional)', 'Safety Inspector', '2018 – 2019', 'Site inspections and toolbox talks.', '']],
        skills: [['Technical', 'Hazard identification', 'Expert'], ['Technical', 'Incident investigation', 'Advanced'], ['Professional', 'Training delivery', 'Advanced']],
        conf: [['Occupational Safety Congress', '2025-05', 'Safety and Compliance', '']],
        cert: [['Basic Occupational Safety and Health', '2019', 'Safety Council (fictional)', ''], ['Standard First Aid Instructor', '2023', 'Red Shield Training (fictional)', 'Valid until 2026-12.']],
        org: [['Safety Practitioners League (fictional)', '2019', 'Active', '']],
        proj: [['Near-Miss Reporting App', 'Simple form and dashboard for near-miss reports.', 'Innovation', 'Product Owner', '2024-02-05', '2024-06-28', 'Completed', 'Near-miss reports tripled in the first quarter.', '']],
        others: [['Hobby', 'Mountain hiking', '', '']], manual: []
      },
      11: {
        summary: 'Software engineer building front-end features for internal tools.', objective: 'Deepen accessibility and testing skills.', background: '',
        edu: [['Northfield State University', 'Bachelor of Science', 'Information Technology', '2023']],
        jobs: [['Brightpath Digital (fictional)', 'Front-End Developer Intern', '2023', 'Built UI components and fixed layout bugs for client websites.', 'Added keyboard navigation to the agency’s component library.']], skills: [['Technical', 'JavaScript', 'Advanced'], ['Technical', 'Accessibility testing', 'Intermediate'], ['Professional', 'Agile collaboration', '']],
        conf: [['Front-End Developers Meetup', '2026-04', 'Software and Technology', '']], cert: [], org: [],
        proj: [['Design System Starter', 'Shared component library for internal apps.', 'Innovation', 'Developer', '2026-05-04', '', 'In Progress', '', '']],
        others: [['Hobby', 'Digital illustration', '', '']], manual: []
      },
      12: {
        summary: 'Finance manager leading budgeting, financial reporting, and audit coordination.', objective: '', background: 'Fifteen years in corporate finance.',
        edu: [['Northfield State University', 'Master in Business Administration', 'Finance', '2012'], ['Northfield State University', 'Bachelor of Science', 'Accountancy', '2008']],
        jobs: [['Harborview Holdings (fictional)', 'Senior Financial Analyst', '2009 – 2014', 'Budget consolidation and variance analysis.', '']],
        skills: [['Technical', 'Financial reporting', 'Expert'], ['Professional', 'Budget planning', 'Expert'], ['Professional', 'Stakeholder communication', 'Advanced']],
        conf: [['Finance Leaders Roundtable', '2024', 'Leadership and Management', '']],
        cert: [['Certified Public Accountant (fictional sample)', '2008', 'Board of Accountancy (fictional)', '']],
        org: [['Finance Executives Circle (fictional)', '2015', 'Active', '']], proj: [], others: [], manual: [['Advanced Budgeting Seminar', '2017', 'Professional Development', '']]
      }
    };
    const employees = people.map(([n, name, position, department, status, dateHired]) => {
      const d = D[n];
      const first = name.split(' ')[0].toLowerCase(), last = name.split(' ').slice(-1)[0].toLowerCase();
      const r = (p, i) => `${p}-${n}-${i}`;
      return normEmp({
        id: E(n), empId: 'EMP-' + String(n).padStart(4, '0'), name, position, department, status, dateHired,
        email: `${first}.${last}@example.com`, phone: `+63 917 000 ${String(n).padStart(4, '0')}`,
        address: 'Sample address — fictional', emergency: '', notes: 'Fictional sample record for demonstration.',
        isSample: true, createdAt: 1700000000000 + n, photo: App.models.samplePortraits.forNumber(n),
        resume: {
          summary: d.summary, objective: d.objective, background: d.background,
          education: d.edu.map((x, i) => ({ id: r('edu', i), school: x[0], degree: x[1], field: x[2], year: x[3] })),
          employment: d.jobs.map((x, i) => ({ id: r('job', i), company: x[0], position: x[1], period: x[2], responsibilities: x[3], experience: x[4] })),
          skills: d.skills.map((x, i) => ({ id: r('sk', i), type: x[0], name: x[1], level: x[2] }))
        },
        conferences: d.conf.map((x, i) => ({ id: r('cf', i), title: x[0], date: x[1], category: x[2], notes: x[3] })),
        certifications: d.cert.map((x, i) => ({ id: r('ct', i), name: x[0], date: x[1], provider: x[2], notes: x[3] })),
        organizations: d.org.map((x, i) => ({ id: r('og', i), name: x[0], joined: x[1], status: x[2], notes: x[3] })),
        projects: d.proj.map((x, i) => ({ id: r('pj', i), title: x[0], description: x[1], category: x[2], role: x[3], start: x[4], end: x[5], status: x[6], contributions: x[7], notes: x[8] })),
        others: d.others.map((x, i) => ({ id: r('ot', i), category: x[0], title: x[1], details: x[2], date: x[3] })),
        trainings: d.manual.map((x, i) => ({ id: r('mt', i), courseId: null, title: x[0], date: x[1], category: x[2], notes: x[3] }))
      });
    });
    const ALL = people.map(p => p[0]);
    // [id, title, category, description, provider, date, start, end, venue, status, notes, registered (numbers), attendance letters]
    const C = [
      ['01', 'Workplace Safety and Emergency Preparedness', 'Safety and Compliance', 'Fire safety, evacuation routes, incident reporting, and the emergency response plan for all staff.', 'Safety Office', '2026-02-18', '08:30', '12:00', 'Main Conference Hall', 'Completed', 'Annual mandatory refresher.', ALL, 'PPLPPPPPAPPE'],
      ['02', 'Data Privacy Compliance Essentials', 'Safety and Compliance', 'Handling personal information, consent, data breach response, and records retention.', 'Legal and Compliance Unit', '2026-04-22', '13:00', '16:30', 'Training Room A', 'Completed', '', [1, 2, 3, 4, 7, 8, 9, 11, 12], 'PPPLPPAPE'],
      ['03', 'Leading High-Performance Teams', 'Leadership and Management', 'Goal setting, delegation, and running effective one-on-ones for people managers.', 'Peak Leadership Partners (fictional)', '2026-06-10', '09:00', '17:00', 'Executive Boardroom', 'Completed', 'Includes a 30-day action plan.', [1, 2, 6, 10, 12], 'PPPLE'],
      ['04', 'Business Writing and Email Etiquette', 'Communication Skills', 'Clear, concise writing for emails, memos, and reports.', 'Training and Development', '2026-08-05', '13:30', '16:30', 'Training Room B', 'Completed', '', [3, 4, 5, 7, 9, 11], 'PPLPAP'],
      ['05', 'Advanced Spreadsheets for Reporting', 'Software and Technology', 'Lookups, pivot tables, and dashboards for monthly reporting.', 'Training and Development', '2025-10-15', '09:00', '12:00', 'Computer Lab', 'Completed', '', [1, 4, 5, 9, 12], 'PPPAP'],
      ['06', 'Cloud Fundamentals Workshop', 'Technical Training', 'Core cloud concepts, shared responsibility, and cost basics.', 'CloudLearn Academy (fictional)', '2026-11-26', '09:00', '16:00', 'Computer Lab', 'Completed', 'Hands-on lab included.', [2, 8, 11], 'PLP'],
      ['07', 'Coaching and Feedback Skills', 'Professional Development', 'Practical coaching conversations and giving balanced feedback.', 'Training and Development', '2026-12-13', '13:00', '17:00', 'Training Room A', 'Ongoing', '', [1, 3, 6, 7, 10], 'PP L '],
      ['08', 'Standard First Aid and Basic Life Support', 'Safety and Compliance', 'Two-day certification course on first aid and CPR.', 'Red Shield Training (fictional)', '2027-01-21', '08:00', '17:00', 'Main Conference Hall', 'Upcoming', 'Wear comfortable clothes.', [6, 7, 9, 10, 11], ''],
      ['09', 'Mindfulness and Stress Management', 'Personal Development', 'Simple techniques for focus, rest, and managing workload stress.', 'Wellness Committee', '2025-11-20', '15:00', '17:00', 'Training Room B', 'Completed', '', [2, 3, 5, 6, 8, 12], 'PAPPLE'],
      ['10', 'Records Management Procedures', 'Administrative Training', 'Filing standards, retention schedules, and document control.', 'Administration', '2026-03-11', '09:00', '11:00', 'Training Room A', 'Cancelled', 'Cancelled due to venue conflict; to be rescheduled.', [7, 9], '']
    ];
    const map = { P: 'Present', A: 'Absent', L: 'Late', E: 'Excused' };
    const attendance = {};
    const courses = C.map(([id, title, category, description, provider, date, start, end, venue, status, notes, reg, marks]) => {
      const cid = 'sample-crs-' + id;
      attendance[cid] = {};
      reg.forEach((n, i) => { const s = map[(marks || '')[i]]; if (s) attendance[cid][E(n)] = s; });
      return normCourse({ id: cid, title, category, description, provider, date, start, end, venue, status, notes, registered: reg.map(E), isSample: true, createdAt: 1700000000000 + +id });
    });
    return { version: 1, employees, courses, attendance, categories: [...DEFAULT_CATEGORIES], prefs: { samplePortraits: true, sampleEmployment: true } };
  }

  /** One-time: give saved sample employees that have no previous employment the sample records. */
  function fillEmployment(db) {
    if (!db || (db.prefs && db.prefs.sampleEmployment)) return false;
    const fresh = build().employees;
    let changed = false;
    db.employees.forEach(e => {
      if (!e.isSample || (e.resume.employment || []).length) return;
      const src = fresh.find(f => f.id === e.id);
      if (src && src.resume.employment.length) { e.resume.employment = src.resume.employment.map(x => ({ ...x })); changed = true; }
    });
    db.prefs = { ...(db.prefs || {}), sampleEmployment: true };
    return true;
  }

  App.models.sampleData = { build, fillEmployment };
})(window.App);

/* Entry point for Vite. The app is plain JavaScript files that share one namespace (window.App), so they are
 * imported here only for their side effects, in the order they depend on each other. New code is TypeScript (src/).
 * The Supabase backend is imported right after the local one: when .env names a project, it takes its place
 * before any controller reads App.models.backend. */
import '../style.css';
import '../js/core/constants.js';
import '../js/core/utils.js';
import '../js/models/vault.js';
import '../js/models/backend.js';
import './backend/supabase';
import '../js/models/store.js';
import './samples';
import '../js/models/employeeModel.js';
import '../js/models/courseModel.js';
import '../js/models/attendanceModel.js';
import '../js/models/reportModel.js';
import '../js/views/components.js';
import '../js/views/skeletonView.js';
import '../js/views/charts.js';
import '../js/views/select.js';
import '../js/views/combo.js';
import '../js/views/datepicker.js';
import '../js/views/timepicker.js';
import '../js/views/menu.js';
import '../js/views/modal.js';
import '../js/views/print.js';
import './exports'; // PDF and Excel writers: downloaded after login, see the file
import '../js/views/docPreview.js';
import '../js/views/homeView.js';
import '../js/views/profileView.js';
import '../js/views/trainingView.js';
import '../js/views/courseView.js';
import '../js/views/historyView.js';
import '../js/views/reportsView.js';
import '../js/views/exportView.js';
import '../js/views/dataView.js';
import '../js/controllers/state.js';
import '../js/controllers/router.js';
import '../js/controllers/filterPanel.js';
import '../js/controllers/employeeController.js';
import '../js/controllers/homeController.js';
import '../js/controllers/profileController.js';
import '../js/controllers/trainingController.js';
import '../js/controllers/courseController.js';
import '../js/controllers/historyController.js';
import '../js/controllers/reportsController.js';
import '../js/controllers/exportController.js';
import '../js/controllers/dataController.js';
import '../js/views/accountView.js';
import '../js/views/teamView.js';
import '../js/controllers/accountController.js';
import '../js/controllers/teamController.js';
import '../js/views/gateView.js';
import '../js/controllers/gateController.js';
import '../js/app.js';

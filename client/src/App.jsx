import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute, { GuestRoute } from './components/ProtectedRoute';
import PublicLayout from './layouts/PublicLayout';
import DashboardLayout from './layouts/DashboardLayout';
import Home from './pages/public/Home';
import About from './pages/public/About';
import Departments from './pages/public/Departments';
import Doctors from './pages/public/Doctors';
import DoctorDetails from './pages/public/DoctorDetails';
import Login from './pages/public/Login';
import Register from './pages/public/Register';
import ChangePassword from './pages/shared/ChangePassword';
import NotFound from './pages/shared/NotFound';
import Upcoming from './pages/shared/Upcoming';
import Notifications from './pages/shared/Notifications';
import PatientDashboard from './pages/patient/PatientDashboard';
import PatientProfile from './pages/patient/PatientProfile';
import BookAppointment from './pages/patient/BookAppointment';
import MyAppointments from './pages/patient/MyAppointments';
import AppointmentDetails from './pages/patient/AppointmentDetails';
import QueueTracking from './pages/patient/QueueTracking';
import DoctorDashboard from './pages/doctor/DoctorDashboard';
import DoctorAppointments from './pages/doctor/DoctorAppointments';
import DoctorAppointmentDetails from './pages/doctor/DoctorAppointmentDetails';
import DoctorSchedule from './pages/doctor/DoctorSchedule';
import DoctorProfile from './pages/doctor/DoctorProfile';
import ReceptionDashboard from './pages/reception/ReceptionDashboard';
import PatientRegistration from './pages/reception/PatientRegistration';
import PatientSearch from './pages/reception/PatientSearch';
import AppointmentCheckIn from './pages/reception/AppointmentCheckIn';
import QueueManagement from './pages/reception/QueueManagement';
import AccountProfile from './pages/shared/AccountProfile';

import AdminDashboard from './pages/admin/AdminDashboard';
import AdminDoctors from './pages/admin/AdminDoctors';
import AdminDepartments from './pages/admin/AdminDepartments';
import AdminUsers from './pages/admin/AdminUsers';
import AdminSettings from './pages/admin/AdminSettings';
import AdminReports from './pages/admin/AdminReports';
import AdminResourceList from './pages/admin/AdminResourceList';
import AdminSchedules from './pages/admin/AdminSchedules';

// Each role gets its own guarded branch. `pages` maps a path to its screen; any path without
// a screen yet falls back to <Upcoming/> (the staff screens are the next frontend step).
const roleRoutes = (base, role, { index, pages = {}, upcoming = [] }) => (
  <Route path={base} element={<ProtectedRoute roles={[role]} />}>
    <Route element={<DashboardLayout />}>
      <Route index element={index || <Upcoming />} />
      {Object.entries(pages).map(([p, el]) => <Route key={p} path={p} element={el} />)}
      {upcoming.map((p) => <Route key={p} path={p} element={<Upcoming />} />)}
      <Route path="*" element={<Navigate to={base} replace />} />
    </Route>
  </Route>
);

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="departments" element={<Departments />} />
        <Route path="doctors" element={<Doctors />} />
        <Route path="doctors/:id" element={<DoctorDetails />} />
      </Route>

      <Route element={<GuestRoute />}>
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route path="change-password" element={<ChangePassword />} />
      </Route>

      {roleRoutes('/patient', 'patient', {
        index: <PatientDashboard />,
        pages: {
          doctors: <Doctors />, 'doctors/:id': <DoctorDetails patientMode />, book: <BookAppointment />, appointments: <MyAppointments />, 'appointments/:id': <AppointmentDetails />,
          queue: <QueueTracking />, notifications: <Notifications />, profile: <PatientProfile />,
        },
      })}
      {roleRoutes('/doctor', 'doctor', {
        index: <DoctorDashboard />,
        pages: { appointments: <DoctorAppointments />, 'appointments/:id': <DoctorAppointmentDetails />, schedule: <DoctorSchedule />, profile: <DoctorProfile />, notifications: <Notifications /> },
      })}
      {roleRoutes('/receptionist', 'receptionist', {
        index: <ReceptionDashboard />,
        pages: { register: <PatientRegistration />, patients: <PatientSearch />, 'check-in': <AppointmentCheckIn />, queue: <QueueManagement />, notifications: <Notifications />, profile: <AccountProfile /> },
      })}
      {roleRoutes('/admin', 'admin', {
        index: <AdminDashboard />,
        pages: {
          appointments: <AdminResourceList kind="appointments" />, queue: <QueueManagement />,
          patients: <AdminResourceList kind="patients" />, doctors: <AdminDoctors />,
          receptionists: <AdminResourceList kind="receptionists" />, departments: <AdminDepartments />,
          schedules: <AdminSchedules />, reports: <AdminReports />, users: <AdminUsers />,
          settings: <AdminSettings />, notifications: <Notifications />, profile: <AccountProfile />,
        },
      })}

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

import {
  LayoutDashboard, UserRound, Stethoscope, CalendarPlus, CalendarCheck, Ticket, Bell, CalendarClock,
  ClipboardList, Users, UserPlus, Search, ScanLine, Building2, Settings, BarChart3, ShieldCheck, UserCog, Hourglass,
} from 'lucide-react';

export const ROLE_HOME = { patient: '/patient', doctor: '/doctor', receptionist: '/receptionist', admin: '/admin' };
export const ROLE_LABEL = { patient: 'Patient', doctor: 'Doctor', receptionist: 'Receptionist', admin: 'Administrator' };

// Sidebar navigation per role. `end` makes the dashboard link match only its exact path.
export const NAV = {
  patient: [
    { to: '/patient', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/patient/doctors', label: 'Find a doctor', icon: Stethoscope },
    { to: '/patient/book', label: 'Book appointment', icon: CalendarPlus },
    { to: '/patient/appointments', label: 'My appointments', icon: CalendarCheck },
    { to: '/patient/queue', label: 'Queue tracking', icon: Ticket },
    { to: '/patient/notifications', label: 'Notifications', icon: Bell },
    { to: '/patient/profile', label: 'My profile', icon: UserRound },
  ],
  doctor: [
    { to: '/doctor', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/doctor/appointments', label: 'Appointments', icon: CalendarCheck },
    { to: '/doctor/schedule', label: 'My schedule', icon: CalendarClock },
    { to: '/doctor/notifications', label: 'Notifications', icon: Bell },
    { to: '/doctor/profile', label: 'My profile', icon: UserRound },
  ],
  receptionist: [
    { to: '/receptionist', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/receptionist/register', label: 'Register patient', icon: UserPlus },
    { to: '/receptionist/patients', label: 'Patient search', icon: Search },
    { to: '/receptionist/check-in', label: 'Check-in', icon: ScanLine },
    { to: '/receptionist/queue', label: 'Queue', icon: Hourglass },
    { to: '/receptionist/notifications', label: 'Notifications', icon: Bell },
  ],
  admin: [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/appointments', label: 'Appointments', icon: CalendarCheck },
    { to: '/admin/queue', label: 'Queue', icon: Hourglass },
    { to: '/admin/patients', label: 'Patients', icon: Users },
    { to: '/admin/doctors', label: 'Doctors', icon: Stethoscope },
    { to: '/admin/receptionists', label: 'Receptionists', icon: ClipboardList },
    { to: '/admin/departments', label: 'Departments', icon: Building2 },
    { to: '/admin/schedules', label: 'Schedules', icon: CalendarClock },
    { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
    { to: '/admin/users', label: 'Users and logs', icon: UserCog },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ],
};

export const STATUS_STYLE = {
  pending: { label: 'Pending', cls: 'bg-warn-light text-warn' },
  confirmed: { label: 'Confirmed', cls: 'bg-brand-light text-brand' },
  rejected: { label: 'Rejected', cls: 'bg-bad-light text-bad' },
  cancelled: { label: 'Cancelled', cls: 'bg-bad-light text-bad' },
  checked_in: { label: 'Checked in', cls: 'bg-brand-light text-brand-dark' },
  in_progress: { label: 'In progress', cls: 'bg-warn-light text-warn' },
  completed: { label: 'Completed', cls: 'bg-ok-light text-ok' },
  waiting: { label: 'Waiting', cls: 'bg-warn-light text-warn' },
  arrived: { label: 'Arrived', cls: 'bg-brand-light text-brand' },
  now_serving: { label: 'Now serving', cls: 'bg-ok-light text-ok' },
  skipped: { label: 'Skipped', cls: 'bg-slate-100 text-slate-600' },
  active: { label: 'Active', cls: 'bg-ok-light text-ok' },
  inactive: { label: 'Inactive', cls: 'bg-slate-100 text-slate-600' },
};

export { ShieldCheck };

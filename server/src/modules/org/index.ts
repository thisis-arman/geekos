/** Org module: company settings, departments, sites and holidays (ORG-01–06). */
export { departmentsRouter, holidaysRouter, settingsRouter, sitesRouter } from './org.routes';
export { getSettings } from './settings.service';
export { Department, type DepartmentDoc } from './department.model';
export { Site, type SiteDoc } from './site.model';
export { Holiday, type HolidayDoc } from './holiday.model';
export {
  loadCalendar,
  setLeaveSource,
  workingDays,
  type Calendar,
  type CalendarPerson,
} from './calendar.service';

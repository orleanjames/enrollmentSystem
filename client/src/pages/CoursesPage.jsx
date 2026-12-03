import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  MoreVertical,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';

const NEW_SECTION = '__new__';

const ROOM_OPTIONS = [
  ...Array.from({ length: 20 }, (_, i) => `Room ${301 + i}`),
  ...Array.from({ length: 20 }, (_, i) => `Lab ${1 + i}`)
];

const UNIT_OPTIONS = ['1', '2', '3', '4', '5'];

function formatAcademicYearLabel(schoolYear = '') {
  const clean = String(schoolYear).trim();
  return clean ? `ACADEMIC YEAR ${clean}` : 'ACADEMIC YEAR';
}

function formatSemesterHeading(semester = '') {
  const s = String(semester).trim();
  if (s.toLowerCase() === 'summer') return 'MIDYEAR / SUMMER';
  return s.toUpperCase();
}

function formatOrdinalYear(year) {
  const n = Number(year);
  if (n === 1) return '1st Year';
  if (n === 2) return '2nd Year';
  if (n === 3) return '3rd Year';
  if (n === 4) return '4th Year';
  if (n === 5) return '5th Year';
  return `${n || 1}st Year`;
}

function formatTime12h(timeStr = '') {
  const parts = String(timeStr).trim().split(':');
  if (parts.length < 2) return timeStr;
  let hours = Number(parts[0]);
  const minutes = parts[1].slice(0, 2);
  if (Number.isNaN(hours)) return timeStr;
  const period = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return `${hours}:${minutes} ${period}`;
}

function formatScheduleText(item) {
  if (item.schedule_text) return item.schedule_text;
  const day = item.schedule_label || item.day_of_week || '';
  const start = item.start_time ? formatTime12h(item.start_time) : '';
  const end = item.end_time ? formatTime12h(item.end_time) : '';
  const timeRange = start && end ? `${start} - ${end}` : start || end;
  return [day, timeRange].filter(Boolean).join(' ');
}

function parseScheduleText(scheduleStr = '', fallback = {}) {
  const raw = String(scheduleStr).trim();
  const match = raw.match(
    /^([A-Za-z/]+)\s+(\d{1,2}:\d{2}\s*(?:AM|PM)?)\s*-\s*(\d{1,2}:\d{2}\s*(?:AM|PM)?)$/i
  );

  const to24h = (val, fallbackTime) => {
    if (!val) return fallbackTime || '08:00:00';
    const trimmed = val.trim().toUpperCase();
    const ampmMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
    if (!ampmMatch) {
      return trimmed.length === 5 ? `${trimmed}:00` : trimmed;
    }
    let hr = Number(ampmMatch[1]);
    const min = ampmMatch[2];
    const mer = ampmMatch[3];
    if (mer === 'PM' && hr < 12) hr += 12;
    if (mer === 'AM' && hr === 12) hr = 0;
    return `${String(hr).padStart(2, '0')}:${min}:00`;
  };

  if (match) {
    const dayToken = match[1];
    const dayMap = {
      mon: 'Monday',
      tue: 'Tuesday',
      wed: 'Wednesday',
      thu: 'Thursday',
      fri: 'Friday',
      sat: 'Saturday',
      sun: 'Sunday'
    };
    const normalizedDay =
      dayMap[dayToken.slice(0, 3).toLowerCase()] || fallback.day_of_week || 'Monday';

    return {
      day_of_week: normalizedDay,
      start_time: to24h(match[2], fallback.start_time),
      end_time: to24h(match[3], fallback.end_time)
    };
  }

  return {
    day_of_week: fallback.day_of_week || 'Monday',
    start_time: fallback.start_time || '08:00:00',
    end_time: fallback.end_time || '11:00:00'
  };
}

const DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday'
];

// Strict parser for the Add Schedule form. Accepts "Monday 8:00 AM - 9:30 AM",
// "Mon 8:00-9:30 AM", etc. Returns null when the text cannot be understood.
function parseScheduleStrict(text = '') {
  const m = String(text)
    .trim()
    .match(
      /^([A-Za-z]+)\s+(\d{1,2}):(\d{2})\s*(AM|PM)?\s*-\s*(\d{1,2}):(\d{2})\s*(AM|PM)$/i
    );
  if (!m) return null;

  const token = m[1].toLowerCase();
  if (token.length < 3) return null;
  const day = DAY_NAMES.find((d) => d.toLowerCase().startsWith(token));
  if (!day) return null;

  const to24 = (h, min, meridiem) => {
    let hr = Number(h);
    if (hr < 1 || hr > 12 || Number(min) > 59) return null;
    const mer = meridiem.toUpperCase();
    if (mer === 'PM' && hr < 12) hr += 12;
    if (mer === 'AM' && hr === 12) hr = 0;
    return `${String(hr).padStart(2, '0')}:${min}:00`;
  };

  const endMer = m[7];
  const start = to24(m[2], m[3], m[4] || endMer);
  const end = to24(m[5], m[6], endMer);
  if (!start || !end || end <= start) return null;

  return { day_of_week: day, start_time: start, end_time: end };
}

function formatUnitsValue(units) {
  const num = Number(units);
  if (Number.isNaN(num) || !units) return '3';
  return Number.isInteger(num) ? String(num) : String(num);
}

function formatFacultyOptionLabel(fac) {
  const raw = `${fac.first_name || ''} ${fac.last_name || ''}`.trim();
  if (!raw) return fac.faculty_name || 'Instructor';
  return raw.toLowerCase().startsWith('prof.') ? raw : `Prof. ${raw}`;
}

export default function CoursesPage() {
  const [data, setData] = useState({
    courses: [],
    offerings: [],
    programs: [],
    faculty: [],
    terms: []
  });
  const [openTermIds, setOpenTermIds] = useState([]);
  const [expandedSections, setExpandedSections] = useState({});
  const [notice, setNotice] = useState(null);

  // Create Schedule modal state
  const [createModal, setCreateModal] = useState(null);
  const [createError, setCreateError] = useState('');
  const [savingCreate, setSavingCreate] = useState(false);

  // Edit Block Table modal state
  const [blockModal, setBlockModal] = useState(null);
  const [savingBlock, setSavingBlock] = useState(false);
  const blockScrollRef = useRef(null);

  async function load() {
    try {
      const response = await api.get('/admin/courses');
      const payload = response.data || {};
      const nextData = {
        courses: payload.courses || [],
        offerings: payload.offerings || [],
        programs: payload.programs || [],
        faculty: payload.faculty || [],
        terms: payload.terms || []
      };
      setData(nextData);

    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
    }
  }

  useEffect(() => {
    load();
  }, []);

  const courseByCode = useMemo(() => {
    const map = new Map();
    (data.courses || []).forEach((c) => {
      if (c.course_code) {
        map.set(String(c.course_code).trim().toLowerCase(), c);
      }
    });
    return map;
  }, [data.courses]);

  const facultyOptions = useMemo(() => {
    return (data.faculty || []).map((f) => ({
      id: String(f.user_id),
      label: formatFacultyOptionLabel(f)
    }));
  }, [data.faculty]);

  function toggleTermAccordion(termId) {
    setOpenTermIds((current) =>
      current.includes(termId)
        ? current.filter((id) => id !== termId)
        : [...current, termId]
    );
  }

  function toggleSectionCard(sectionKey) {
    setExpandedSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey]
    }));
  }

  const termGroups = useMemo(() => {
    const groupsMap = new Map();

    (data.terms || []).forEach((term) => {
      groupsMap.set(term.term_id, {
        term,
        offerings: []
      });
    });

    (data.offerings || []).forEach((offering) => {
      const tId = offering.term_id;
      if (!groupsMap.has(tId)) {
        groupsMap.set(tId, {
          term: {
            term_id: tId,
            school_year: offering.school_year || 'Current AY',
            semester: offering.semester || '1st Semester',
            is_active: false
          },
          offerings: []
        });
      }
      groupsMap.get(tId).offerings.push(offering);
    });

    return Array.from(groupsMap.values()).map(({ term, offerings }) => {
      const sectionMap = new Map();

      offerings.forEach((item) => {
        const secCode = item.section_code || 'Unassigned Section';
        const key = `${term.term_id}::${secCode}`;

        if (!sectionMap.has(key)) {
          sectionMap.set(key, {
            key,
            termId: term.term_id,
            sectionCode: secCode,
            programName:
              item.program_name || item.program_code || 'Academic Program',
            yearLevel: item.year_level || 1,
            items: []
          });
        }

        sectionMap.get(key).items.push(item);
      });

      return {
        term,
        totalSchedules: offerings.length,
        sections: Array.from(sectionMap.values())
      };
    });
  }, [data.terms, data.offerings]);

  // ---- Add Schedule (pop-up form table) --------------------------------
  const createCourseOptions = useMemo(() => {
    if (!createModal) return [];
    return (data.courses || []).filter(
      (c) =>
        String(c.program_id) === String(createModal.program_id) &&
        Number(c.year_level) === Number(createModal.year_level)
    );
  }, [data.courses, createModal?.program_id, createModal?.year_level]);

  const createSectionOptions = useMemo(() => {
    if (!createModal) return [];
    return sectionsForScope(
      createModal.term_id,
      createModal.program_id,
      createModal.year_level
    );
  }, [data.offerings, createModal?.term_id, createModal?.program_id, createModal?.year_level]);

  // Program / year of an offering. Falls back to the course record when the
  // API response does not include them.
  function offeringScope(o) {
    const course = (data.courses || []).find(
      (c) => String(c.course_id) === String(o.course_id)
    );
    return {
      programId: String(o.program_id ?? course?.program_id ?? ''),
      yearLevel: Number(o.year_level ?? course?.year_level ?? 0)
    };
  }

  function sectionsForScope(termId, programId, yearLevel) {
    const codes = new Set();
    (data.offerings || []).forEach((o) => {
      if (!o.section_code || String(o.term_id) !== String(termId)) return;
      const scope = offeringScope(o);
      if (
        scope.programId === String(programId) &&
        scope.yearLevel === Number(yearLevel)
      ) {
        codes.add(String(o.section_code));
      }
    });
    return Array.from(codes).sort();
  }

  // Next section code from what is already in the database for this
  // course + year + term: BSBA-1A -> BSBA-1B -> BSBA-1C ...
  function suggestNextSectionCode(termId, programId, yearLevel) {
    const program = (data.programs || []).find(
      (p) => String(p.program_id) === String(programId)
    );
    const year = Number(yearLevel) || 1;
    const defaultHead = `${program?.program_code || 'SEC'}-`;

    let maxLetter = '';
    let head = defaultHead;
    sectionsForScope(termId, programId, yearLevel).forEach((code) => {
      const m = String(code).trim().match(/^(.*?)(\d)\s*([A-Za-z])$/);
      if (!m || Number(m[2]) !== year) return;
      const letter = m[3].toUpperCase();
      if (letter > maxLetter) {
        maxLetter = letter;
        head = m[1];
      }
    });

    const nextLetter = maxLetter
      ? String.fromCharCode(maxLetter.charCodeAt(0) + 1)
      : 'A';
    if (nextLetter > 'Z') return '';
    return `${head}${year}${nextLetter}`;
  }

  function makeCreateRow(course) {
    return {
      temp_id: `create-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      code: course?.course_code || '',
      course_id: course?.course_id || '',
      subject_title: course?.course_title || '',
      units: course ? formatUnitsValue(course.units ?? 3) : '3',
      schedule: '',
      room: ROOM_OPTIONS[0],
      faculty_user_id: ''
    };
  }

  function openCreateModal() {
    const activeTerm = (data.terms || []).find((t) => Boolean(t.is_active));
    const termId = activeTerm
      ? String(activeTerm.term_id)
      : data.terms[0]
      ? String(data.terms[0].term_id)
      : '';
    const programId = data.programs[0] ? String(data.programs[0].program_id) : '';
    const year = '1';
    const sections = sectionsForScope(termId, programId, year);
    const firstCourse = (data.courses || []).find(
      (c) =>
        String(c.program_id) === programId && Number(c.year_level) === Number(year)
    );
    setCreateError('');
    setCreateModal({
      term_id: termId,
      program_id: programId,
      year_level: year,
      section_choice: sections[0] || NEW_SECTION,
      new_section_code: sections[0]
        ? ''
        : suggestNextSectionCode(termId, programId, year),
      new_section_auto: true,
      rows: [makeCreateRow(firstCourse)]
    });
  }

  function closeCreateModal() {
    setCreateModal(null);
    setCreateError('');
  }

  // Changing course / year / term refreshes the section list and subject codes.
  function changeCreateScope(patch) {
    setCreateModal((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      const sections = sectionsForScope(
        next.term_id,
        next.program_id,
        next.year_level
      );
      if (next.section_choice !== NEW_SECTION && !sections.includes(next.section_choice)) {
        next.section_choice = sections[0] || NEW_SECTION;
      }
      if (next.section_choice === NEW_SECTION && next.new_section_auto) {
        next.new_section_code = suggestNextSectionCode(
          next.term_id,
          next.program_id,
          next.year_level
        );
      }
      const courses = (data.courses || []).filter(
        (c) =>
          String(c.program_id) === String(next.program_id) &&
          Number(c.year_level) === Number(next.year_level)
      );
      next.rows = next.rows.map((r) =>
        courses.some((c) => String(c.course_id) === String(r.course_id))
          ? r
          : { ...makeCreateRow(courses[0]), temp_id: r.temp_id }
      );
      return next;
    });
  }

  function updateCreateRow(tempId, patch) {
    setCreateModal((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.temp_id === tempId ? { ...r, ...patch } : r))
    }));
  }

  function handleCreateCodeChange(tempId, nextCode) {
    const course = createCourseOptions.find((c) => c.course_code === nextCode);
    updateCreateRow(tempId, {
      code: nextCode,
      course_id: course?.course_id || '',
      subject_title: course?.course_title || '',
      units: course ? formatUnitsValue(course.units ?? 3) : '3'
    });
  }

  function addCreateRow() {
    setCreateModal((prev) => {
      const unused =
        createCourseOptions.find(
          (c) => !prev.rows.some((r) => String(r.course_id) === String(c.course_id))
        ) || createCourseOptions[0];
      return { ...prev, rows: [...prev.rows, makeCreateRow(unused)] };
    });
  }

  function removeCreateRow(tempId) {
    setCreateModal((prev) => ({
      ...prev,
      rows: prev.rows.filter((r) => r.temp_id !== tempId)
    }));
  }

  async function saveCreateSchedule(e) {
    e.preventDefault();
    if (!createModal) return;
    setCreateError('');

    const sectionCode = String(
      createModal.section_choice === NEW_SECTION
        ? createModal.new_section_code
        : createModal.section_choice
    )
      .trim()
      .toUpperCase();

    if (!createModal.program_id || !createModal.term_id) {
      setCreateError('Select a course and an academic term.');
      return;
    }
    if (!sectionCode) {
      setCreateError('Enter a section code.');
      return;
    }
    if (!createModal.rows.length) {
      setCreateError('Add at least one subject row.');
      return;
    }

    // Validate every row before saving anything.
    const prepared = [];
    const seen = new Set();
    for (const [index, row] of createModal.rows.entries()) {
      const label = `Row ${index + 1}${row.code ? ` (${row.code})` : ''}`;
      if (!row.course_id) {
        setCreateError(`${label}: select a subject code.`);
        return;
      }
      if (seen.has(String(row.course_id))) {
        setCreateError(`${label}: ${row.code} is listed more than once.`);
        return;
      }
      seen.add(String(row.course_id));

      const alreadyScheduled = (data.offerings || []).some(
        (o) =>
          String(o.term_id) === String(createModal.term_id) &&
          String(o.course_id) === String(row.course_id) &&
          String(o.section_code).toUpperCase() === sectionCode
      );
      if (alreadyScheduled) {
        setCreateError(
          `${label}: ${row.code} is already scheduled in ${sectionCode} for this term. Use the section's edit menu to change it.`
        );
        return;
      }

      const parsed = parseScheduleStrict(row.schedule);
      if (!parsed) {
        setCreateError(
          `${label}: write the schedule like "Monday 8:00 AM - 9:30 AM" (one day per row, end time after start time).`
        );
        return;
      }
      prepared.push({ row, parsed });
    }

    setSavingCreate(true);
    const savedIds = [];
    try {
      for (const { row, parsed } of prepared) {
        await api.post('/admin/offerings', {
          course_id: Number(row.course_id),
          term_id: Number(createModal.term_id),
          faculty_user_id: row.faculty_user_id ? Number(row.faculty_user_id) : null,
          section_code: sectionCode,
          day_of_week: parsed.day_of_week,
          start_time: parsed.start_time,
          end_time: parsed.end_time,
          room: row.room,
          capacity: 40
        });
        savedIds.push(row.temp_id);
      }

      setNotice({
        type: 'success',
        text: `Added ${savedIds.length} subject${savedIds.length === 1 ? '' : 's'} to ${sectionCode}.`
      });
      closeCreateModal();
      await load();
    } catch (error) {
      const message = error.response
        ? getErrorMessage(error)
        : error.message || getErrorMessage(error);
      if (savedIds.length) {
        // Keep only the rows that were NOT saved so nothing is added twice.
        setCreateModal((prev) => ({
          ...prev,
          rows: prev.rows.filter((r) => !savedIds.includes(r.temp_id))
        }));
        await load();
        setCreateError(
          `${savedIds.length} row(s) were saved. The rest failed: ${message}`
        );
      } else {
        setCreateError(message);
      }
    } finally {
      setSavingCreate(false);
    }
  }

  function resolveFacultyUserId(row) {
    if (row.faculty_user_id) return String(row.faculty_user_id);
    const target = String(row.instructor || '').trim().toLowerCase();
    if (!target) return '';
    const match = facultyOptions.find(
      (opt) => opt.label.toLowerCase() === target
    );
    return match ? match.id : '';
  }

  function openBlockEditor(sec) {
    setBlockModal({
      termId: sec.termId,
      sectionCode: sec.sectionCode,
      programName: sec.programName,
      yearLevel: sec.yearLevel,
      rows: sec.items.map((item) => {
        const matchedCourse =
          (data.courses || []).find((c) => c.course_id === item.course_id) ||
          courseByCode.get(String(item.course_code || '').trim().toLowerCase());

        const resolvedCode = matchedCourse?.course_code || item.course_code || '';
        const resolvedTitle =
          matchedCourse?.course_title || item.course_title || '';
        const resolvedUnits = formatUnitsValue(
          item.units ?? matchedCourse?.units ?? 3
        );
        const resolvedRoom = item.room || ROOM_OPTIONS[0];

        return {
          temp_id: `existing-${item.offering_id}`,
          offering_id: item.offering_id,
          course_id: matchedCourse?.course_id || item.course_id || '',
          faculty_user_id: item.faculty_user_id ? String(item.faculty_user_id) : '',
          capacity: item.capacity || 40,
          is_open: item.is_open !== undefined ? Boolean(item.is_open) : true,
          day_of_week: item.day_of_week || 'Monday',
          start_time: item.start_time || '08:00:00',
          end_time: item.end_time || '11:00:00',
          code: resolvedCode,
          subject_title: resolvedTitle,
          units: resolvedUnits,
          schedule: formatScheduleText(item),
          room: resolvedRoom,
          instructor: item.faculty_name || ''
        };
      })
    });
  }

  function addSubjectRowToBlock() {
    if (!blockModal) return;
    const defaultCourse = data.courses[0] || null;
    const defaultFaculty = facultyOptions[0] || null;
    const nextNum = blockModal.rows.length + 1;

    setBlockModal({
      ...blockModal,
      rows: [
        ...blockModal.rows,
        {
          temp_id: `new-${Date.now()}-${nextNum}`,
          offering_id: null,
          course_id: defaultCourse?.course_id || '',
          faculty_user_id: defaultFaculty?.id || '',
          capacity: 40,
          is_open: true,
          day_of_week: 'Monday',
          start_time: '08:00:00',
          end_time: '11:00:00',
          code: defaultCourse?.course_code || '',
          subject_title: defaultCourse?.course_title || '',
          units: formatUnitsValue(defaultCourse?.units ?? 3),
          schedule: 'Mon 8:00 AM - 11:00 AM',
          room: 'Room 301',
          instructor: defaultFaculty?.label || ''
        }
      ]
    });
  }

  function handleCodeChange(tempId, nextCode) {
    if (!blockModal) return;
    const matched = courseByCode.get(String(nextCode).trim().toLowerCase());

    setBlockModal({
      ...blockModal,
      rows: blockModal.rows.map((r) => {
        if (r.temp_id !== tempId) return r;
        return {
          ...r,
          code: nextCode,
          course_id: matched?.course_id || '',
          subject_title: matched?.course_title || '',
          units: matched ? formatUnitsValue(matched.units ?? 3) : r.units || '3'
        };
      })
    });
  }

  function updateBlockRow(tempId, field, value) {
    if (!blockModal) return;
    setBlockModal({
      ...blockModal,
      rows: blockModal.rows.map((r) =>
        r.temp_id === tempId ? { ...r, [field]: value } : r
      )
    });
  }

  function handleInstructorChange(tempId, nextFacultyId) {
    if (!blockModal) return;
    const found = facultyOptions.find((f) => f.id === nextFacultyId);
    setBlockModal({
      ...blockModal,
      rows: blockModal.rows.map((r) =>
        r.temp_id === tempId
          ? {
              ...r,
              faculty_user_id: nextFacultyId,
              instructor: found ? found.label : ''
            }
          : r
      )
    });
  }

  function removeBlockRow(tempId) {
    if (!blockModal) return;
    setBlockModal({
      ...blockModal,
      rows: blockModal.rows.filter((r) => r.temp_id !== tempId)
    });
  }

  function scrollBlockTable(direction) {
    const el = blockScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 220, behavior: 'smooth' });
  }

  async function saveBlockTableChanges(e) {
    e.preventDefault();
    if (!blockModal) return;
    setSavingBlock(true);

    try {
      for (const row of blockModal.rows) {
        const matchedCourse =
          (data.courses || []).find(
            (c) => String(c.course_id) === String(row.course_id)
          ) || courseByCode.get(String(row.code || '').trim().toLowerCase());

        if (!matchedCourse?.course_id) {
          throw new Error(
            `Please select a valid course code for row "${row.code || 'Untitled'}".`
          );
        }

        const parsedSched = parseScheduleText(row.schedule, row);
        const resolvedFacultyId = resolveFacultyUserId(row) || null;
        const resolvedUnits = Number(row.units ?? matchedCourse.units ?? 3) || 3;

        if (row.offering_id) {
          await api.put(`/admin/offerings/${row.offering_id}`, {
            course_id: matchedCourse.course_id,
            course_code: matchedCourse.course_code,
            course_title: matchedCourse.course_title,
            units: resolvedUnits,
            faculty_user_id: resolvedFacultyId,
            section_code: blockModal.sectionCode,
            day_of_week: parsedSched.day_of_week,
            start_time: parsedSched.start_time,
            end_time: parsedSched.end_time,
            room: row.room,
            capacity: Number(row.capacity) || 40,
            is_open: Boolean(row.is_open)
          });
        } else {
          await api.post('/admin/offerings', {
            course_id: matchedCourse.course_id,
            term_id: blockModal.termId,
            faculty_user_id: resolvedFacultyId,
            section_code: blockModal.sectionCode,
            day_of_week: parsedSched.day_of_week,
            start_time: parsedSched.start_time,
            end_time: parsedSched.end_time,
            room: row.room || 'Room 301',
            capacity: Number(row.capacity) || 40
          });
        }
      }

      setNotice({
        type: 'success',
        text: `Saved schedule changes for ${blockModal.sectionCode}.`
      });
      setBlockModal(null);
      await load();
    } catch (error) {
      setNotice({
        type: 'error',
        text: error.response
          ? getErrorMessage(error)
          : error.message || getErrorMessage(error)
      });
    } finally {
      setSavingBlock(false);
    }
  }

  return (
    <div className="page-wrap">
      <PageHeader
        title="Course & Scheduling"
        subtitle="Select an academic term to view class schedules by section."
        action={
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              className="btn-primary"
              onClick={openCreateModal}
            >
              <Plus size={16} /> Create Schedule
            </button>
          </div>
        }
      />

      {notice && (
        <div className="mb-5">
          <Notice type={notice.type}>{notice.text}</Notice>
        </div>
      )}

      <section className="space-y-3">
        {termGroups.map(({ term, totalSchedules, sections }) => {
          const isTermOpen = openTermIds.includes(term.term_id);

          return (
            <div
              key={term.term_id}
              className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs"
            >
              <button
                type="button"
                onClick={() => toggleTermAccordion(term.term_id)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-gray-50/70"
              >
                <div className="flex items-center gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600">
                    {isTermOpen ? (
                      <ChevronUp size={18} />
                    ) : (
                      <ChevronDown size={18} />
                    )}
                  </span>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-gray-400">
                      {formatAcademicYearLabel(term.school_year)}
                    </p>
                    <p className="mt-0.5 text-base font-extrabold tracking-tight text-gray-900">
                      {formatSemesterHeading(term.semester)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {Boolean(term.is_active) && (
                    <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-green-800">
                      Active Term
                    </span>
                  )}
                  <span className="text-xs font-medium text-gray-500">
                    {totalSchedules} schedule{totalSchedules === 1 ? '' : 's'}
                  </span>
                </div>
              </button>

              {isTermOpen && (
                <div className="space-y-4 border-t border-gray-100 bg-[#f8faf9] p-4 sm:p-5">
                  {sections.map((sec) => {
                    const isExpanded = Boolean(expandedSections[sec.key]);
                    const totalUnits = sec.items.reduce(
                      (sum, row) => sum + (Number(row.units) || 3),
                      0
                    );

                    return (
                      <div
                        key={sec.key}
                        className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xs"
                      >
                        <div className="flex items-center justify-between gap-3 px-5 py-4">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="inline-flex rounded-md bg-green-100 px-2.5 py-1 text-xs font-bold text-[#15803d]">
                              {sec.sectionCode}
                            </span>
                            <span className="text-xs text-gray-500 sm:text-sm">
                              {sec.programName} &middot;{' '}
                              {formatOrdinalYear(sec.yearLevel)} &middot;{' '}
                              {sec.items.length} subject
                              {sec.items.length === 1 ? '' : 's'} &middot;{' '}
                              {formatUnitsValue(totalUnits)} units
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleSectionCard(sec.key)}
                              className="rounded-md p-1.5 text-[#15803d] transition hover:bg-green-50"
                              title={isExpanded ? 'Collapse section' : 'Expand section'}
                            >
                              {isExpanded ? (
                                <ChevronUp size={15} />
                              ) : (
                                <ChevronDown size={15} />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => openBlockEditor(sec)}
                              className="rounded-md p-1.5 text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"
                              title={`Edit schedule for ${sec.sectionCode}`}
                            >
                              <MoreVertical size={16} />
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-100 text-sm">
                              <thead className="bg-[#15803d] text-white">
                                <tr>
                                  <th className="px-5 py-3 text-left text-xs font-semibold">
                                    Code
                                  </th>
                                  <th className="px-5 py-3 text-left text-xs font-semibold">
                                    Subject Title
                                  </th>
                                  <th className="px-5 py-3 text-left text-xs font-semibold">
                                    Units
                                  </th>
                                  <th className="px-5 py-3 text-left text-xs font-semibold">
                                    Schedule
                                  </th>
                                  <th className="px-5 py-3 text-left text-xs font-semibold">
                                    Room
                                  </th>
                                  <th className="px-5 py-3 text-left text-xs font-semibold">
                                    Instructor
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100 bg-white">
                                {sec.items.map((row, idx) => (
                                  <tr
                                    key={row.offering_id}
                                    className={
                                      idx === 0
                                        ? 'bg-green-50/40'
                                        : 'hover:bg-gray-50/70'
                                    }
                                  >
                                    <td className="whitespace-nowrap px-5 py-3.5 text-xs font-bold text-[#15803d] sm:text-sm">
                                      {row.course_code}
                                    </td>
                                    <td className="px-5 py-3.5 text-xs font-medium uppercase tracking-wide text-gray-800 sm:text-[13px]">
                                      {row.course_title}
                                    </td>
                                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-gray-700 sm:text-sm">
                                      {formatUnitsValue(row.units ?? 3)}
                                    </td>
                                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-gray-700 sm:text-sm">
                                      {formatScheduleText(row)}
                                    </td>
                                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-gray-700 sm:text-sm">
                                      {row.room}
                                    </td>
                                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-gray-700 sm:text-sm">
                                      {row.faculty_name?.trim() || 'Unassigned'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {!sections.length && (
                    <div className="rounded-xl border border-dashed border-gray-200 bg-white py-8 text-center text-sm text-gray-500">
                      No class schedules found for this academic term.
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {!termGroups.length && (
          <div className="card py-10 text-center text-sm text-gray-500">
            No academic terms or class schedules found.
          </div>
        )}
      </section>

      {/* Add Schedule Modal (pop-up form table) */}
      {createModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 sm:p-6"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeCreateModal();
          }}
        >
          <div className="max-h-[92vh] w-full max-w-[1060px] overflow-y-auto rounded-[20px] bg-white px-6 py-6 shadow-2xl sm:px-8 sm:py-7">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[22px] font-bold tracking-tight text-gray-900">
                  Add Schedule
                </h2>
                <p className="mt-1 text-[13px] text-gray-500">
                  Subject code and title stay synced; add multiple rows and
                  click Save All Changes when finished.
                </p>
              </div>
              <button
                type="button"
                onClick={closeCreateModal}
                className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveCreateSchedule}>
              {/* Scope: Course / Year Level / Section */}
              <div className="grid gap-4 rounded-2xl border border-gray-200 bg-[#f8faf9] p-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-gray-800">
                    Course
                  </label>
                  <select
                    value={createModal.program_id}
                    onChange={(e) =>
                      changeCreateScope({ program_id: e.target.value })
                    }
                    className="w-full rounded-[10px] border border-gray-200 bg-white px-3 py-2.5 text-[13px] text-gray-800 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    required
                  >
                    <option value="">Select Course</option>
                    {(data.programs || []).map((p) => (
                      <option key={p.program_id} value={p.program_id}>
                        {p.program_code} - {p.program_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-bold text-gray-800">
                    Year Level
                  </label>
                  <select
                    value={createModal.year_level}
                    onChange={(e) =>
                      changeCreateScope({ year_level: e.target.value })
                    }
                    className="w-full rounded-[10px] border border-gray-200 bg-white px-3 py-2.5 text-[13px] text-gray-800 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    required
                  >
                    {[1, 2, 3, 4, 5].map((y) => (
                      <option key={y} value={String(y)}>
                        {formatOrdinalYear(y)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-bold text-gray-800">
                    Section
                  </label>
                  <select
                    value={createModal.section_choice}
                    onChange={(e) => {
                      const choice = e.target.value;
                      setCreateModal({
                        ...createModal,
                        section_choice: choice,
                        new_section_auto: true,
                        new_section_code:
                          choice === NEW_SECTION
                            ? suggestNextSectionCode(
                                createModal.term_id,
                                createModal.program_id,
                                createModal.year_level
                              )
                            : createModal.new_section_code
                      });
                    }}
                    className="w-full rounded-[10px] border border-[#15803d] bg-white px-3 py-2.5 text-[13px] font-semibold text-gray-800 outline-none transition focus:ring-2 focus:ring-[#15803d]/15"
                    required
                  >
                    {createSectionOptions.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                    <option value={NEW_SECTION}>+ New Section...</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-bold text-gray-800">
                    Academic Term
                  </label>
                  <select
                    value={createModal.term_id}
                    onChange={(e) =>
                      changeCreateScope({ term_id: e.target.value })
                    }
                    className="w-full rounded-[10px] border border-gray-200 bg-white px-3 py-2.5 text-[13px] text-gray-800 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    required
                  >
                    <option value="">Select Term</option>
                    {(data.terms || []).map((t) => (
                      <option key={t.term_id} value={t.term_id}>
                        {t.school_year} &middot; {t.semester}
                        {t.is_active ? ' (Active)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {createModal.section_choice === NEW_SECTION && (
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-bold text-gray-800">
                      New Section Code{' '}
                      <span className="text-xs font-normal text-gray-500">
                        (auto-suggested, you can edit)
                      </span>
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      value={createModal.new_section_code}
                      onChange={(e) =>
                        setCreateModal({
                          ...createModal,
                          new_section_code: e.target.value,
                          new_section_auto: false
                        })
                      }
                      placeholder="E.G. BSCS 1A"
                      className="w-full rounded-[10px] border border-gray-200 bg-white px-3.5 py-2.5 text-[13px] uppercase text-gray-800 outline-none transition placeholder:normal-case placeholder:text-gray-400 focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15 sm:max-w-sm"
                      required
                    />
                  </div>
                )}
              </div>

              {/* Subject rows */}
              <div className="mt-5 overflow-x-auto rounded-xl border border-gray-100">
                <table className="w-full min-w-[900px] border-collapse">
                  <thead>
                    <tr className="bg-gray-50 text-left text-[13px] font-semibold text-gray-600">
                      <th className="px-3.5 py-3">Code</th>
                      <th className="px-3.5 py-3">Subject Title</th>
                      <th className="px-3.5 py-3">Units</th>
                      <th className="px-3.5 py-3">Schedule</th>
                      <th className="px-3.5 py-3">Room</th>
                      <th className="px-3.5 py-3">Instructor</th>
                      <th className="w-8 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {createModal.rows.map((row) => (
                      <tr key={row.temp_id} className="align-middle">
                        <td className="px-3.5 py-3">
                          <select
                            value={row.code}
                            onChange={(e) =>
                              handleCreateCodeChange(row.temp_id, e.target.value)
                            }
                            className="w-32 rounded-[10px] border border-gray-200 bg-white px-3 py-2.5 text-[13px] font-bold text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                            required
                          >
                            <option value="">Select Code</option>
                            {createCourseOptions.map((c) => (
                              <option key={c.course_id} value={c.course_code}>
                                {c.course_code}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-3.5 py-3">
                          <input
                            type="text"
                            readOnly
                            tabIndex={-1}
                            value={row.subject_title}
                            placeholder="Corresponding subject name"
                            className="w-64 cursor-not-allowed rounded-[10px] border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-[13px] font-medium text-gray-700 outline-none"
                          />
                        </td>

                        <td className="px-3.5 py-3">
                          <input
                            type="text"
                            readOnly
                            tabIndex={-1}
                            value={row.units}
                            className="w-16 cursor-not-allowed rounded-[10px] border border-gray-200 bg-gray-50 px-3 py-2.5 text-center text-[13px] text-gray-700 outline-none"
                          />
                        </td>

                        <td className="px-3.5 py-3">
                          <input
                            type="text"
                            value={row.schedule}
                            onChange={(e) =>
                              updateCreateRow(row.temp_id, {
                                schedule: e.target.value
                              })
                            }
                            placeholder="Monday 8:00 AM - 9:30 AM"
                            className="w-56 rounded-[10px] border border-gray-200 px-3.5 py-2.5 text-[13px] text-gray-800 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                            required
                          />
                        </td>

                        <td className="px-3.5 py-3">
                          <select
                            value={row.room}
                            onChange={(e) =>
                              updateCreateRow(row.temp_id, {
                                room: e.target.value
                              })
                            }
                            className="w-36 rounded-[10px] border border-gray-200 bg-white px-3 py-2.5 text-[13px] text-gray-800 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                            required
                          >
                            {ROOM_OPTIONS.map((rm) => (
                              <option key={rm} value={rm}>
                                {rm}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-3.5 py-3">
                          <select
                            value={row.faculty_user_id}
                            onChange={(e) =>
                              updateCreateRow(row.temp_id, {
                                faculty_user_id: e.target.value
                              })
                            }
                            className="w-52 rounded-[10px] border border-[#15803d] bg-white px-3 py-2.5 text-[13px] text-gray-800 outline-none transition focus:ring-2 focus:ring-[#15803d]/15"
                          >
                            <option value="">Unassigned</option>
                            {facultyOptions.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3 pr-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeCreateRow(row.temp_id)}
                            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                            title="Remove row"
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}

                    {!createModal.rows.length && (
                      <tr>
                        <td
                          colSpan="7"
                          className="py-8 text-center text-sm text-gray-500"
                        >
                          No subject rows yet. Click &ldquo;Add Subject Row&rdquo;.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {!createCourseOptions.length && createModal.program_id && (
                <p className="mt-3 text-xs text-amber-700">
                  No subjects are registered for this course and year level yet.
                  Add them under Courses first.
                </p>
              )}

              {createError && (
                <div className="mt-4">
                  <Notice type="error">{createError}</Notice>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-5">
                <button
                  type="button"
                  onClick={addCreateRow}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#15803d]/60 bg-white px-4 py-2.5 text-[13px] font-semibold text-[#15803d] transition hover:bg-green-50"
                >
                  <Plus size={15} /> Add Subject Row
                </button>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={closeCreateModal}
                    className="rounded-[10px] border border-gray-200 bg-white px-5 py-2.5 text-[13px] font-semibold text-gray-700 transition hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCreate}
                    className="rounded-[10px] bg-[#15803d] px-5 py-2.5 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#166534] disabled:opacity-50"
                  >
                    {savingCreate ? 'Saving...' : 'Save All Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Block Table Modal */}
      {blockModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4 sm:p-6"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setBlockModal(null);
          }}
        >
          <div className="max-h-[92vh] w-full max-w-[1060px] overflow-y-auto rounded-[20px] bg-white px-6 py-6 shadow-2xl sm:px-8 sm:py-7">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[22px] font-bold tracking-tight text-gray-900">
                  Edit Block Table &mdash; {blockModal.sectionCode}
                </h2>
                <p className="mt-1 text-[13px] text-gray-500">
                  Edit the schedule fields for {blockModal.sectionCode}, then click
                  Save All Changes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBlockModal(null)}
                className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveBlockTableChanges}>
              <div ref={blockScrollRef} className="overflow-x-auto pb-1">
                <table className="min-w-[900px] w-full border-collapse">
                  <thead>
                    <tr className="border-b border-gray-100 text-left text-[13px] font-semibold text-gray-500">
                      <th className="pb-3.5 pr-3.5">Code</th>
                      <th className="pb-3.5 pr-3.5">Subject Title</th>
                      <th className="pb-3.5 pr-3.5">Units</th>
                      <th className="pb-3.5 pr-3.5">Schedule</th>
                      <th className="pb-3.5 pr-3.5">Room</th>
                      <th className="pb-3.5 pr-2">Instructor</th>
                      <th className="w-8 pb-3.5 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {blockModal.rows.map((row) => {
                      const rowRooms = ROOM_OPTIONS.includes(row.room)
                        ? ROOM_OPTIONS
                        : row.room
                        ? [row.room, ...ROOM_OPTIONS]
                        : ROOM_OPTIONS;

                      const selectedFacultyId = resolveFacultyUserId(row);

                      return (
                        <tr key={row.temp_id} className="align-middle">
                          <td className="py-3 pr-3.5">
                            <select
                              value={row.code}
                              onChange={(e) =>
                                handleCodeChange(row.temp_id, e.target.value)
                              }
                              className="w-32 rounded-[10px] border border-gray-200 bg-white px-3 py-2.5 text-[13px] font-bold text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                              required
                            >
                              <option value="">Select Code</option>
                              {row.code &&
                                !courseByCode.has(
                                  String(row.code).trim().toLowerCase()
                                ) && (
                                  <option value={row.code}>{row.code}</option>
                                )}
                              {(data.courses || []).map((c) => (
                                <option key={c.course_id} value={c.course_code}>
                                  {c.course_code}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="py-3 pr-3.5">
                            <input
                              type="text"
                              readOnly
                              tabIndex={-1}
                              value={row.subject_title}
                              placeholder="Corresponding subject name"
                              className="w-64 cursor-not-allowed rounded-[10px] border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-[13px] font-medium text-gray-700 outline-none"
                            />
                          </td>

                          <td className="py-3 pr-3.5">
                            <select
                              value={formatUnitsValue(row.units)}
                              onChange={(e) =>
                                updateBlockRow(row.temp_id, 'units', e.target.value)
                              }
                              className="w-20 rounded-[10px] border border-gray-200 bg-white px-2.5 py-2.5 text-[13px] text-gray-800 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                            >
                              {!UNIT_OPTIONS.includes(formatUnitsValue(row.units)) && (
                                <option value={formatUnitsValue(row.units)}>
                                  {formatUnitsValue(row.units)}
                                </option>
                              )}
                              {UNIT_OPTIONS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="py-3 pr-3.5">
                            <input
                              type="text"
                              value={row.schedule}
                              onChange={(e) =>
                                updateBlockRow(
                                  row.temp_id,
                                  'schedule',
                                  e.target.value
                                )
                              }
                              placeholder="Monday 8:00 AM - 9:30 AM"
                              className="w-56 rounded-[10px] border border-gray-200 px-3.5 py-2.5 text-[13px] text-gray-800 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                              required
                            />
                          </td>

                          <td className="py-3 pr-3.5">
                            <select
                              value={row.room}
                              onChange={(e) =>
                                updateBlockRow(row.temp_id, 'room', e.target.value)
                              }
                              className="w-36 rounded-[10px] border border-gray-200 bg-white px-3 py-2.5 text-[13px] text-gray-800 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                              required
                            >
                              {rowRooms.map((rm) => (
                                <option key={rm} value={rm}>
                                  {rm}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="py-3 pr-2">
                            <select
                              value={selectedFacultyId}
                              onChange={(e) =>
                                handleInstructorChange(
                                  row.temp_id,
                                  e.target.value
                                )
                              }
                              className="w-52 rounded-[10px] border border-[#15803d] bg-white px-3 py-2.5 text-[13px] text-gray-800 outline-none transition focus:ring-2 focus:ring-[#15803d]/15"
                            >
                              <option value="">Unassigned</option>
                              {selectedFacultyId &&
                                !facultyOptions.some(
                                  (f) => f.id === selectedFacultyId
                                ) && (
                                  <option value={selectedFacultyId}>
                                    {row.instructor || 'Assigned Instructor'}
                                  </option>
                                )}
                              {facultyOptions.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.label}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => removeBlockRow(row.temp_id)}
                              className="rounded-lg p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                              title="Remove row"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-3 flex items-center gap-2 text-gray-400">
                <button
                  type="button"
                  onClick={() => scrollBlockTable(-1)}
                  className="rounded p-0.5 hover:bg-gray-100 hover:text-gray-600"
                  aria-label="Scroll table left"
                >
                  <ChevronLeft size={12} />
                </button>
                <div className="h-2.5 flex-1 rounded-full bg-gray-200/80 p-0.5">
                  <div className="h-full w-4/5 rounded-full bg-gray-400/90" />
                </div>
                <button
                  type="button"
                  onClick={() => scrollBlockTable(1)}
                  className="rounded p-0.5 hover:bg-gray-100 hover:text-gray-600"
                  aria-label="Scroll table right"
                >
                  <ChevronRight size={12} />
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={addSubjectRowToBlock}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#15803d]/60 bg-white px-4 py-2.5 text-[13px] font-semibold text-[#15803d] transition hover:bg-green-50"
                >
                  <Plus size={15} /> Add Subject Row
                </button>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setBlockModal(null)}
                    className="rounded-[10px] border border-gray-200 bg-white px-5 py-2.5 text-[13px] font-semibold text-gray-700 transition hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingBlock}
                    className="rounded-[10px] bg-[#15803d] px-5 py-2.5 text-[13px] font-semibold text-white shadow-xs transition hover:bg-[#166534] disabled:opacity-50"
                  >
                    {savingBlock ? 'Saving...' : 'Save All Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
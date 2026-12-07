/**
 * calendar.js
 *
 * Draws the month grid and handles month navigation.
 */

let onScreenDate = new Date();

const MAX_TASKS_IN_CELL = 2;

/**
 * Moves the calendar to another month and redraws it.
 * Parameter: {number} num - 1 = next month, -1 = previous month, 0 = just redraw.
 */
function updateOnScreen(num) {
  switch (num) {
    case 1:
      onScreenDate = new Date(onScreenDate.getFullYear(), onScreenDate.getMonth() + 2, 0);
      break;
    case -1:
      onScreenDate = new Date(onScreenDate.getFullYear(), onScreenDate.getMonth(), 0);
      break;
    default:
      break;
  }

  document.getElementById("current-month").textContent = `${onScreenDate.toLocaleString("default", {
    month: "long",
  })} ${onScreenDate.getFullYear()}`;
  generateCalendar(onScreenDate);
}

/** Jumps back to the current month. */
function goToToday() {
  onScreenDate = new Date();
  updateOnScreen(0);
}

/**
 * Shows the month that contains a YYYY-MM-DD date (used after adding a task to another month).
 */
function showMonthOf(dateString) {
  const [year, month] = dateString.split("-").map(Number);
  if (!year || !month) return;
  if (year !== onScreenDate.getFullYear() || month - 1 !== onScreenDate.getMonth()) {
    onScreenDate = new Date(year, month - 1, 1);
  }
}

/** Redraws everything that depends on tasks. Called after a task is added, edited or removed. */
function refreshTaskViews() {
  generateCalendar(onScreenDate);
  populateUpcomingEvents();
}

function generateCalendar(today) {
  const calendarElement = document.getElementById("calendar");
  calendarElement.innerHTML = "";

  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInPrevMonth = new Date(year, month, 0).getDate();
  // Only draw the weeks this month needs (4-6 rows), not a fixed 6.
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  const now = new Date();
  const isThisMonth = year === now.getFullYear() && month === now.getMonth();

  /* Muted days from the previous month */
  for (let i = 0; i < firstWeekday; i++) {
    calendarElement.appendChild(makeFillerCell(daysInPrevMonth - firstWeekday + 1 + i));
  }

  /* Days of this month */
  for (let day = 1; day <= daysInMonth; day++) {
    calendarElement.appendChild(makeDayCell(day, isThisMonth && day === now.getDate()));
  }

  /* Muted days from the next month */
  const trailing = totalCells - firstWeekday - daysInMonth;
  for (let i = 1; i <= trailing; i++) {
    calendarElement.appendChild(makeFillerCell(i));
  }
}

function makeFillerCell(number) {
  const cell = document.createElement("div");
  cell.className = "inactive-date";
  cell.setAttribute("aria-hidden", "true");
  const num = document.createElement("span");
  num.className = "date-num";
  num.textContent = number;
  cell.appendChild(num);
  return cell;
}

function makeDayCell(day, isToday) {
  const dateString = generateDateString(day);
  const tasks = getTasksForDate(dateString);
  const status = localStorage.getItem(`${dateString}-stat`);

  const cell = document.createElement("div");
  cell.className = "date";
  if (isToday) cell.classList.add("current-date");
  cell.dataset.day = day;
  cell.setAttribute("role", "button");
  cell.tabIndex = 0;

  const fullDate = new Date(onScreenDate.getFullYear(), onScreenDate.getMonth(), day).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const taskNote = tasks.length ? `, ${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}` : "";
  const statusNote = status ? `, rated ${status}` : "";
  cell.setAttribute("aria-label", `${fullDate}${taskNote}${statusNote}`);

  const num = document.createElement("span");
  num.className = "date-num";
  num.textContent = day;
  cell.appendChild(num);

  if (status === "good" || status === "decent" || status === "bad") {
    const rating = document.createElement("span");
    rating.className = `day-rating ${status}`;
    rating.title = `Rated ${status}`;
    cell.appendChild(rating);
  }

  tasks.slice(0, MAX_TASKS_IN_CELL).forEach((task) => {
    const chip = document.createElement("div");
    chip.className = "task";
    const time = document.createElement("span");
    time.className = "task-time";
    time.textContent = task.time;
    const title = document.createElement("span");
    title.className = "task-title";
    title.textContent = task.title;
    chip.append(time, " ", title);
    cell.appendChild(chip);
  });

  if (tasks.length > MAX_TASKS_IN_CELL) {
    const more = document.createElement("div");
    more.className = "see-More";
    more.textContent = `+${tasks.length - MAX_TASKS_IN_CELL} more`;
    cell.appendChild(more);
  }

  cell.addEventListener("click", () => openPopup(day));
  cell.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPopup(day);
    }
  });
  return cell;
}

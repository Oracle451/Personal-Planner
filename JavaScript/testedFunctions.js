/**
 * testedFunctions.js - Data helpers for tasks, dates, calories and streaks.
 *
 * Everything in this file works on localStorage (and, for populateUpcomingEvents,
 * a tiny bit of DOM) so it can be unit tested with Jest. UI code lives in
 * script.js, calendar.js, meals.js, workout.js and theme.js.
 *
 * Task storage format (kept from v1.0 so existing saves keep working):
 *   `${date}-taskStart`, `${date}-taskAmount` - first and last slot in use
 *   `${date}-task{n}`, `-desc{n}`, `-time{n}`, `-addy{n}` - the task in slot n
 */

/* ------------------------------------------------------------------------- */
/* Small helpers                                                             */
/* ------------------------------------------------------------------------- */

/**
 * Escapes text so it is safe to place inside innerHTML or an attribute value.
 * Everything a user can type (task titles, meal names...) goes through this.
 */
function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value).replace(
        /[&<>"']/g,
        (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])
    );
}

/**
 * Formats a Date as YYYY-MM-DD using the *local* time zone.
 * (toISOString() uses UTC, which gives tomorrow's date every evening in the US.)
 */
function formatLocalDate(date) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Builds a YYYY-MM-DD string for a day number.
 * Parameter: {number} day - Day of the month (overflow rolls into other months).
 * Parameter: {boolean} bool - true = relative to the real current month,
 *                             false/undefined = relative to the month on screen.
 */
function generateDateString(day, bool) {
    const base = bool ? new Date() : onScreenDate;
    return formatLocalDate(new Date(base.getFullYear(), base.getMonth(), day));
}

/**
 * Formats a 24-hour "HH:MM" string into 12-hour format with am/pm ("1:05 pm").
 */
function fixTime(timeStr) {
    const [hours, minutes] = timeStr.split(":");
    let hourNum = parseInt(hours);
    const minuteNum = parseInt(minutes);

    if (hourNum > 0 && hourNum <= 12) {
        timeStr = `${hourNum}`;
    } else if (hourNum > 12) {
        timeStr = `${hourNum - 12}`;
    } else if (hourNum === 0) {
        timeStr = "12";
    }

    timeStr += minuteNum < 10 ? `:0${minuteNum}` : `:${minuteNum}`;
    timeStr += hourNum >= 12 ? " pm" : " am";
    return timeStr;
}

/**
 * Converts "5:30 pm" into minutes after midnight (1050). Returns null if it can't be read.
 */
function timeToMinutes(timeStr) {
    const match = /^(\d{1,2}):(\d{2})\s*(am|pm)$/i.exec(String(timeStr || "").trim());
    if (!match) return null;
    let hours = parseInt(match[1], 10) % 12;
    if (match[3].toLowerCase() === "pm") hours += 12;
    return hours * 60 + parseInt(match[2], 10);
}

/**
 * Converts "12:15 am" into the "00:15" value an <input type="time"> needs.
 * Returns "" if the text can't be read.
 */
function timeTo24Hour(timeStr) {
    const minutes = timeToMinutes(timeStr);
    if (minutes === null) return "";
    const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
    const mm = String(minutes % 60).padStart(2, "0");
    return `${hh}:${mm}`;
}

/* ------------------------------------------------------------------------- */
/* Tasks                                                                     */
/* ------------------------------------------------------------------------- */

/**
 * Checks if a day has any tasks in localStorage. Also tidies up the
 * bookkeeping keys of days whose tasks were all removed.
 * @returns {boolean} True if tasks exist, false otherwise.
 */
function doesDayHaveTasks(dateString) {
    let total = -1;
    if (
        localStorage.getItem(`${dateString}-taskAmount`) !== null &&
        localStorage.getItem(`${dateString}-taskAmount`) > 0
    ) {
        const taskAmount = localStorage.getItem(`${dateString}-taskAmount`);
        const taskStart = localStorage.getItem(`${dateString}-taskStart`);
        total = taskAmount - taskStart;
    }

    if (total < 0) {
        localStorage.removeItem(`${dateString}-taskAmount`);
        localStorage.removeItem(`${dateString}-taskStart`);
        return false;
    }
    return true;
}

/**
 * Returns the tasks of one day as objects, earliest time first.
 * Each task: { index, title, time, desc, addy }
 */
function getTasksForDate(dateString) {
    if (!doesDayHaveTasks(dateString)) return [];

    // parseInt matters: comparing the raw strings ("9" <= "10") is false.
    const start = parseInt(localStorage.getItem(`${dateString}-taskStart`), 10) || 1;
    const amount = parseInt(localStorage.getItem(`${dateString}-taskAmount`), 10) || 0;
    const tasks = [];

    for (let k = start; k <= amount; k++) {
        const title = localStorage.getItem(`${dateString}-task${k}`);
        if (title === null) continue;
        tasks.push({
            index: k,
            title,
            time: localStorage.getItem(`${dateString}-time${k}`) || "",
            desc: localStorage.getItem(`${dateString}-desc${k}`) || "",
            addy: localStorage.getItem(`${dateString}-addy${k}`) || "",
        });
    }

    const rank = (t) => {
        const minutes = timeToMinutes(t.time);
        return minutes === null ? Infinity : minutes;
    };
    tasks.sort((a, b) => rank(a) - rank(b) || a.index - b.index);
    return tasks;
}

/**
 * Adds a task to the end of a day's list.
 * Parameter: {string} date - YYYY-MM-DD
 * Parameter: {{title, desc, time, addy}} task - time is already formatted ("5:30 pm")
 * @returns {number} The slot the task was stored in.
 */
function appendTaskToDate(date, task) {
    let slot;
    if (!doesDayHaveTasks(date)) {
        localStorage.setItem(`${date}-taskStart`, "1");
        slot = 1;
    } else {
        slot = parseInt(localStorage.getItem(`${date}-taskAmount`), 10) + 1;
    }
    localStorage.setItem(`${date}-taskAmount`, String(slot));
    writeTaskSlot(date, slot, task);
    return slot;
}

function writeTaskSlot(date, slot, task) {
    localStorage.setItem(`${date}-task${slot}`, task.title);
    localStorage.setItem(`${date}-desc${slot}`, task.desc || "");
    localStorage.setItem(`${date}-time${slot}`, task.time);
    localStorage.setItem(`${date}-addy${slot}`, task.addy || "");
}

/**
 * Reads the add/edit task form and saves the task (new or edited).
 * Parameter: {number} taskNumb - Slot of the task being edited (0 for a new task).
 * Parameter: {string} oldDate - The date the task had before editing.
 * @returns {boolean} true if a task was saved, false if the form was incomplete.
 */
function addTask(taskNumb, oldDate) {
    const date = document.getElementById("date").value;
    const rawTime = document.getElementById("time").value;
    const address = document.getElementById("location").value.trim();
    const desc = document.getElementById("desc").value.trim();
    const title = document.getElementById("title").value.trim();

    if (!title || !date || !rawTime) return false;

    const task = { title, desc, time: fixTime(rawTime), addy: address };

    if (taskNumb && oldDate === date) {
        // Editing without changing the date: overwrite that slot and leave the
        // rest of the day alone (v1.0 reset taskAmount here and hid other tasks).
        writeTaskSlot(date, taskNumb, task);
        return true;
    }

    appendTaskToDate(date, task);
    if (taskNumb && oldDate && oldDate !== date) {
        removeTaskData(oldDate, taskNumb);
    }
    return true;
}

/**
 * Removes a task from localStorage without touching the screen.
 * The first task of the day is moved into the freed slot, so the list never has holes.
 */
function removeTaskData(when, which) {
    const taskStart = parseInt(localStorage.getItem(`${when}-taskStart`), 10);
    if (isNaN(taskStart)) return;

    localStorage.setItem(`${when}-task${which}`, localStorage.getItem(`${when}-task${taskStart}`));
    localStorage.setItem(`${when}-desc${which}`, localStorage.getItem(`${when}-desc${taskStart}`));
    localStorage.setItem(`${when}-time${which}`, localStorage.getItem(`${when}-time${taskStart}`));
    localStorage.setItem(`${when}-addy${which}`, localStorage.getItem(`${when}-addy${taskStart}`));
    localStorage.setItem(`${when}-taskStart`, taskStart + 1);

    localStorage.removeItem(`${when}-task${taskStart}`);
    localStorage.removeItem(`${when}-desc${taskStart}`);
    localStorage.removeItem(`${when}-time${taskStart}`);
    localStorage.removeItem(`${when}-addy${taskStart}`);
}

/**
 * Removes a task and refreshes the calendar and upcoming list (when they exist).
 * Parameter: {string} when - The date string of the task.
 * Parameter: {number} which - The task slot to remove.
 */
function removeTask(when, which) {
    removeTaskData(when, which);
    if (typeof refreshTaskViews === "function") refreshTaskViews();
}

/**
 * Fills the "Upcoming Events" box with up to 5 tasks from the next 8 days.
 * Tasks that already happened earlier today are skipped.
 */
function populateUpcomingEvents() {
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const section = document.getElementById("upcoming-event-sect");
    let taskCount = 0;

    section.innerHTML = `<p id="no-Tasks" class="empty-note">Nothing to do...</p>`;

    for (let i = 0; i < 8 && taskCount < 5; i++) {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
        const dateString = formatLocalDate(day);
        const label = day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

        for (const task of getTasksForDate(dateString)) {
            if (taskCount >= 5) break;
            const minutes = timeToMinutes(task.time);
            if (i === 0 && minutes !== null && minutes < nowMinutes) continue;

            const card = document.createElement("article");
            card.className = "upcoming-event";
            card.innerHTML = `
                <p class="event-title">${escapeHtml(task.title)}</p>
                <p class="event-meta">${escapeHtml(label)} &middot; ${escapeHtml(task.time)}</p>
                ${task.addy ? `<p class="event-where">${escapeHtml(task.addy)}</p>` : ""}
                ${task.desc ? `<p class="event-desc">${escapeHtml(task.desc)}</p>` : ""}
            `;
            section.appendChild(card);
            taskCount++;
        }
    }

    document.getElementById("no-Tasks").textContent = taskCount > 0 ? "" : "Nothing to do...";
    section.classList.toggle("has-events", taskCount > 0);
}

/* ------------------------------------------------------------------------- */
/* Day ratings and streaks                                                   */
/* ------------------------------------------------------------------------- */

/**
 * Counts consecutive days rated "good", ending today.
 * If today hasn't been rated yet the count starts from yesterday, so the
 * streak doesn't read 0 every morning. A "decent" or "bad" today ends it.
 * Parameter: {Date} today - Defaults to the current date.
 */
function calculateStreak(today) {
    const day = today ? new Date(today) : new Date();
    day.setHours(0, 0, 0, 0);

    if (localStorage.getItem(`${formatLocalDate(day)}-stat`) === null) {
        day.setDate(day.getDate() - 1);
    }

    let streak = 0;
    while (localStorage.getItem(`${formatLocalDate(day)}-stat`) === "good") {
        streak++;
        day.setDate(day.getDate() - 1);
    }
    return streak;
}

/* ------------------------------------------------------------------------- */
/* Calories                                                                  */
/* ------------------------------------------------------------------------- */

/** Calories recorded for a YYYY-MM-DD date (manual +/- buttons and logged meals). */
function getCaloriesForDate(dateString) {
    return parseInt(localStorage.getItem(`calories-${dateString}`), 10) || 0;
}

/** Adds (or subtracts) calories for a date. Never goes below 0. Returns the new total. */
function addCaloriesToDate(dateString, change) {
    const total = Math.max(getCaloriesForDate(dateString) + (parseInt(change, 10) || 0), 0);
    localStorage.setItem(`calories-${dateString}`, total);
    return total;
}

if (typeof module !== "undefined" && typeof module.exports !== "undefined") {
    module.exports = {
        generateDateString,
        doesDayHaveTasks,
        addTask,
        removeTask,
        removeTaskData,
        populateUpcomingEvents,
        fixTime,
        escapeHtml,
        formatLocalDate,
        timeToMinutes,
        timeTo24Hour,
        getTasksForDate,
        appendTaskToDate,
        calculateStreak,
        getCaloriesForDate,
        addCaloriesToDate,
    };
}

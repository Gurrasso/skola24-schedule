//
// CONFIG
//

const TIMETABLE_URL = "http://your_ip_address:5000/timetable"

const KEYCHAIN_NAME = "timetable_api_key"

// How often the widget should try to fetch/update the timetable
const CACHE_DURATION = 60 * 60 * 1000 // 1 hour


//
// Script/widget
//

if (!Keychain.contains(KEYCHAIN_NAME)) {
	throw new Error(
		"API key not configured in Scriptable Keychain.\n" +
		'Run a separate setup script with:\n\n' +
		`Keychain.set("${KEYCHAIN_NAME}", "YOUR_API_KEY")`
	)
}
const API_KEY = Keychain.get(KEYCHAIN_NAME)


let timetable = null
let cache_age = Infinity

const fm = FileManager.local()

const cache_path = fm.joinPath(
	fm.documentsDirectory(),
	"timetable.json"
)

const updated_path = fm.joinPath(
	fm.documentsDirectory(),
	"timetable_updated.txt"
)


let should_fetch = true

if (fm.fileExists(cache_path) && fm.fileExists(updated_path)) {
	const last_updated = Number(fm.readString(updated_path))

	if (Number.isFinite(last_updated)) {
		cache_age = Date.now() - last_updated
		should_fetch = cache_age < 0 || cache_age >= CACHE_DURATION
	}
}


if (should_fetch) {
	try {
		const request = new Request(TIMETABLE_URL)
		request.timeoutInterval = 5

		request.headers = {
			"Authorization": `Bearer ${API_KEY}`
		}

		
		const response = await request.loadString()
		const status = request.response.statusCode

		if (status < 200 || status >= 300) {
			throw new Error(`HTTP ${status}`)
		}

		const data = JSON.parse(response)

		if (!validate_timetable(data)) {
			throw new Error("API returned invalid timetable")
		}

		timetable = data

		// Save fresh timetable
		fm.writeString(
			cache_path,
			JSON.stringify(timetable)
		)

		// Save fetch time
		fm.writeString(
			updated_path,
			String(Date.now())
		)

		cache_age = 0

	} catch (error) {
		console.log("Request failed:", error)
	}
}

if (!timetable && fm.fileExists(cache_path)) {
	try {
		const data = JSON.parse(fm.readString(cache_path))

		if (!validate_timetable(data)) {
			throw new Error("Cached timetable is invalid")
		}

		timetable = data

		// If we have cached data but no valid timestamp,
		// treat it as stale.
		if (!Number.isFinite(cache_age)) {
			cache_age = CACHE_DURATION + 1
		}
	} catch (error) {
		console.log("Cache is invalid:", error)
		timetable = null
	}
}


let widget = new ListWidget()

if (timetable){
	let lesson_data = get_relevant_lesson(timetable)
	if (lesson_data){
		build_widget(lesson_data)
	} else {
		build_no_lessons_widget()
	}
} else {
	build_error_widget()
}

function format_minutes(minutes) {
	// Nothing to format
	if (minutes === null) { return "" }

	const hours = Math.floor(minutes / 60)
	const mins = minutes % 60

	if (hours > 0) {
		return ` | ${hours} h ${mins} min`
	}

	return ` | ${mins} min`
}

function get_relevant_lesson(data) {
	const days = ["Sö", "Må", "Ti", "On", "To", "Fr", "Lö"]
	const now = new Date()

	const current_day = now.getDay()
	const current_minutes = now.getHours() * 60 + now.getMinutes()

	// Search today, then the following 6 days
	for (let offset = 0; offset < 7; offset++) {
		const day_index = (current_day + offset) % 7
		const day_name = days[day_index]

		const day_data = data.find(day => day[day_name])

		if (!day_data) continue

		const lessons = day_data[day_name].lessons

		for (const lesson of lessons) {
			const [start_hour, start_minute] = lesson.start.split(":")
			const [end_hour, end_minute] = lesson.end.split(":")

			const start_minutes =
				Number(start_hour) * 60 + Number(start_minute)

			const end_minutes =
				Number(end_hour) * 60 + Number(end_minute)

			// Lesson is currently in progress
			if (
				offset === 0 &&
				current_minutes >= start_minutes &&
				current_minutes < end_minutes
			) {
				if (lesson.name === "Lunch") { continue }
				const minutes_until = end_minutes - current_minutes

				return {
					lesson: lesson,
					day: "",
					minutes_until: minutes_until
				}
			}

			// If today, ignore lessons that have already started/ended
			if (offset === 0 && start_minutes <= current_minutes) {
				continue
			}

			// Minutes from now until the lesson starts
			const minutes_until =
				(offset * 24 * 60) +
				start_minutes -
				current_minutes

			return {
				lesson: lesson,
				day: offset === 0 ? "" : day_name.concat(" | "),
				minutes_until: offset !== 0 ? null : minutes_until
			}
		}
	}

	return null
}


function validate_timetable(data) {
	// Timetable should be an array
	if (!Array.isArray(data)) {
		return false
	}

	// Each day should contain a lessons array
	for (const dayData of data) {
		if (typeof dayData !== "object" || dayData === null) {
			return false
		}

		const day = Object.values(dayData)[0]

		if (
			typeof day !== "object" ||
			day === null ||
			!Array.isArray(day.lessons)
		) {
			return false
		}
	}

	return true
}


function build_widget(lesson_data) {
	const lesson = lesson_data.lesson
	let name = widget.addText(lesson.name)
	name.font = Font.boldSystemFont(14)

	let time = widget.addText(
		`${lesson_data.day}${lesson.start} - ${lesson.end}${format_minutes(lesson_data.minutes_until)}`
	)
	time.font = Font.systemFont(14)
	time.minimumScaleFactor = 0.8
	time.lineLimit = 2

	let teachers_and_rooms = widget.addText(
		`${lesson.teachers.join(", ")}		${lesson.rooms.join(", ")}`
	)
	teachers_and_rooms.font = Font.systemFont(14)
	teachers_and_rooms.minimumScaleFactor = 0.8
	teachers_and_rooms.lineLimit = 2

	if (cache_age > CACHE_DURATION) {
		let bottom = widget.addStack()
		bottom.layoutHorizontally()
		bottom.addSpacer()

		let cached = bottom.addImage(
			SFSymbol.named("exclamationmark.triangle.fill").image
		)

		cached.imageSize = new Size(8, 8)
		cached.tintColor = Color.gray()
	}
}

function build_no_lessons_widget(){
	let text = widget.addText("No classes found this week!")
	text.font = Font.boldSystemFont(14)

}

function build_error_widget() {
	let error = widget.addText("⚠️ Invalid data")
	error.font = Font.boldSystemFont(12)

	widget.addSpacer(4)
}

function get_refresh_time(){
	let refresh_minutes = 60

	if (timetable) {
		let lesson_data = get_relevant_lesson(timetable)

		if (lesson_data && lesson_data.minutes_until !== null) {
			const minutes = lesson_data.minutes_until

			if (minutes <= 30) {
				refresh_minutes = 1
			} else if (minutes <= 120) {
				refresh_minutes = 5
			} else {
				refresh_minutes = 30
			}
		}
	}

	return refresh_minutes
}

Script.setWidget(widget)

widget.refreshAfterDate = new Date(Date.now() + get_refresh_time() * 60 * 1000)

Script.complete()

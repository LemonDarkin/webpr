const cityInput = document.getElementById("city-input");
const searchBtn = document.getElementById("search-btn");
const btnToday = document.getElementById("btn-today");
const btnTomorrow = document.getElementById("btn-tomorrow");

let cachedHourlyData = null;
let searchTimeout = null;

// Расшифровка кодов погоды WMO
function parseWeatherCode(code) {
  const map = {
    0: { desc: "Clear sky", icon: "☀️" },
    1: { desc: "Mainly clear", icon: "🌤️" },
    2: { desc: "Partly cloudy", icon: "⛅" },
    3: { desc: "Overcast", icon: "☁️" },
    45: { desc: "Fog", icon: "🌫️" },
    48: { desc: "Depositing rime fog", icon: "🌫️" },
    51: { desc: "Light drizzle", icon: "🌦️" },
    61: { desc: "Slight rain", icon: "🌧️" },
    63: { desc: "Moderate rain", icon: "🌧️" },
    65: { desc: "Heavy rain", icon: "⛈️" },
    71: { desc: "Slight snow", icon: "🌨️" },
    73: { desc: "Moderate snow", icon: "❄️" },
    80: { desc: "Rain showers", icon: "🌦️" },
    95: { desc: "Thunderstorm", icon: "⛈️" }
  };
  return map[code] || { desc: "Partly cloudy", icon: "⛅" };
}

// Полное название направления ветра
function getWindDirectionText(deg) {
  const dirs = [
    "north",
    "northeast",
    "east",
    "southeast",
    "south",
    "southwest",
    "west",
    "northwest"
  ];
  const dir = dirs[Math.round(deg / 45) % 8];
  return `From the ${dir}`;
}

// Форматирование текущей даты в шапке
function updateHeaderDate() {
  const now = new Date();
  const options = { weekday: "long", month: "long", day: "numeric" };
  document.getElementById("current-date").textContent = "📅 " + now.toLocaleDateString("en-US", options);
}

// Отрисовка почасового прогноза (Today / Tomorrow)
function renderHourly(dayOffset = 0) {
  if (!cachedHourlyData) return;
  const grid = document.getElementById("hourly-grid");
  grid.innerHTML = "";

  const nowHour = new Date().getHours();
  const startIndex = dayOffset === 0 ? nowHour : 24 + 8;

  for (let i = 0; i < 8; i++) {
    const idx = startIndex + i;
    if (!cachedHourlyData.time[idx]) break;

    const dateObj = new Date(cachedHourlyData.time[idx]);
    const hourStr = (dayOffset === 0 && i === 0)
      ? "Now"
      : dateObj.toLocaleTimeString("en-US", { hour: "numeric", hour12: true });

    const temp = Math.round(cachedHourlyData.temperature_2m[idx]);
    const info = parseWeatherCode(cachedHourlyData.weather_code[idx]);

    const item = document.createElement("div");
    item.className = `hour-item ${dayOffset === 0 && i === 0 ? "now" : ""}`;
    item.innerHTML = `
      <span class="hour-time">${hourStr}</span>
      <span class="hour-icon">${info.icon}</span>
      <span class="hour-temp">${temp}°</span>
    `;
    grid.appendChild(item);
  }
}

// Отрисовка 7-дневного прогноза
function renderDaily(daily) {
  const list = document.getElementById("daily-list");
  list.innerHTML = "";

  for (let i = 0; i < 7; i++) {
    const dateObj = new Date(daily.time[i]);
    const dayName = i === 0 ? "Today" : dateObj.toLocaleDateString("en-US", { weekday: "long" });
    const minT = Math.round(daily.temperature_2m_min[i]);
    const maxT = Math.round(daily.temperature_2m_max[i]);
    const info = parseWeatherCode(daily.weather_code[i]);

    const row = document.createElement("div");
    row.className = "day-row";
    row.innerHTML = `
      <span class="day-name">${dayName}</span>
      <div class="day-right">
        <span class="day-icon">${info.icon}</span>
        <div class="day-temps">
          <span class="temp-low">${minT}°</span>
          <span class="temp-high">${maxT}°</span>
        </div>
      </div>
    `;
    list.appendChild(row);
  }
}

// Загрузка данных из Open-Meteo API
async function loadWeather(cityQuery, isSilent = false) {
  if (!cityQuery || cityQuery.length < 2) return;

  try {
    const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=en&format=json`);
    const geoData = await geoRes.json();

    if (!geoData.results || geoData.results.length === 0) {
      if (!isSilent) alert("City not found");
      return;
    }

    const place = geoData.results[0];
    const regionText = [place.admin1, place.country_code].filter(Boolean).join(", ");
    document.getElementById("location-label").textContent = `📍 ${regionText}`;
    document.getElementById("city-name").textContent = place.name;

    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&temperature_unit=celsius&wind_speed_unit=kmh`;

    const res = await fetch(weatherUrl);
    const data = await res.json();

    const cur = data.current;
    const curInfo = parseWeatherCode(cur.weather_code);
    const todayMax = Math.round(data.daily.temperature_2m_max[0]);
    const todayMin = Math.round(data.daily.temperature_2m_min[0]);

    // Обновление Hero-блока
    document.getElementById("main-temp").textContent = `${Math.round(cur.temperature_2m)}°`;
    document.getElementById("main-icon").textContent = curInfo.icon;
    document.getElementById("weather-desc").textContent = curInfo.desc;
    document.getElementById("temp-meta").innerHTML = `Feels like ${Math.round(cur.apparent_temperature)}° &nbsp;•&nbsp; H: ${todayMax}° &nbsp; L: ${todayMin}°`;

    // Обновление карточки Wind
    document.getElementById("hl-wind").textContent = Math.round(cur.wind_speed_10m);
    document.getElementById("hl-wind-dir").textContent = getWindDirectionText(cur.wind_direction_10m);

    // Обновление прогнозов
    cachedHourlyData = data.hourly;
    btnToday.classList.add("active");
    btnTomorrow.classList.remove("active");
    renderHourly(0);
    renderDaily(data.daily);

  } catch (err) {
    console.error("Failed to fetch weather:", err);
  }
}

// 1. Живой поиск сразу при вводе текста
cityInput.addEventListener("input", () => {
  clearTimeout(searchTimeout);
  const query = cityInput.value.trim();
  if (query.length >= 2) {
    searchTimeout = setTimeout(() => {
      loadWeather(query, true);
    }, 600);
  }
});

// 2. Поиск по клику на кнопку Search
searchBtn.addEventListener("click", () => {
  clearTimeout(searchTimeout);
  const query = cityInput.value.trim();
  if (query) loadWeather(query, false);
});

// 3. Поиск по нажатию Enter
cityInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    clearTimeout(searchTimeout);
    const query = cityInput.value.trim();
    if (query) loadWeather(query, false);
  }
});

// Переключение Today / Tomorrow
btnToday.addEventListener("click", () => {
  btnToday.classList.add("active");
  btnTomorrow.classList.remove("active");
  renderHourly(0);
});

btnTomorrow.addEventListener("click", () => {
  btnTomorrow.classList.add("active");
  btnToday.classList.remove("active");
  renderHourly(1);
});

// Запуск
updateHeaderDate();
loadWeather("San Francisco");
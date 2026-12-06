export type WeatherCity = {
  id: string;
  name: string;
  adm1: string;
  adm2: string;
  country: string;
  lat: string;
  lon: string;
};

export type WeatherNow = {
  obsTime: string;
  temp: string;
  feelsLike: string;
  icon: string;
  text: string;
  windDir: string;
  windScale: string;
  windSpeed: string;
  humidity: string;
  precip: string;
  pressure: string;
  vis: string;
  cloud: string;
};

export type WeatherHourly = {
  fxTime: string;
  temp: string;
  icon: string;
  text: string;
  windDir: string;
  windScale: string;
  pop: string;
  humidity: string;
};

export type WeatherDaily = {
  fxDate: string;
  sunrise: string;
  sunset: string;
  tempMax: string;
  tempMin: string;
  iconDay: string;
  textDay: string;
  iconNight: string;
  textNight: string;
  windDirDay: string;
  windScaleDay: string;
  humidity: string;
  precip: string;
  uvIndex: string;
};

export type WeatherReport = {
  mode: "qweather" | "mock";
  provider: "qweather";
  configured: boolean;
  cached: boolean;
  fetchedAt: string;
  expiresAt: string;
  warnings: string[];
  location: WeatherCity;
  now: WeatherNow;
  hourly: WeatherHourly[];
  daily: WeatherDaily[];
  fxLink?: string;
};

export type WeatherHistoryItem = {
  id: string;
  locationId: string;
  cityName: string;
  locationLabel: string;
  temp: string;
  text: string;
  icon: string;
  mode: "qweather" | "mock";
  queriedAt: string;
};

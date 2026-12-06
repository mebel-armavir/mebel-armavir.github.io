// Все внешние источники и настройки в одном месте.
// Чтобы перейти на свои серверы (для продакшена), меняются только эти адреса.
export const CONFIG = {
  // Векторная карта OpenStreetMap от OpenFreeMap: бесплатно, без ключа, разрешено коммерческое использование
  styleUrl: 'https://tiles.openfreemap.org/styles/liberty',

  // Поиск адресов по данным OSM (Photon). Публичный сервер — для тестов, для продакшена поднять свой
  geocoder: 'https://photon.komoot.io/api/',
  reverse: 'https://photon.komoot.io/reverse',

  // Автомобильные маршруты по данным OSM (OSRM). Публичный демо-сервер — только для тестов
  router: 'https://router.project-osrm.org/route/v1/driving/',

  // Старт: вся Россия, потом карта перелетает к GPS
  startCenter: [95, 62],
  startZoom: 2.6,

  // Ведение по маршруту
  offRouteMeters: 45,      // дальше — считаем, что съехали
  rerouteCooldownMs: 8000, // не чаще, чем раз в 8 секунд
  arriveMeters: 30,

  // Персонализация под заказчика (следующие этапы: своя 3D-модель, номера, свой голос)
  car: { color: '#e23b3b', plate: '' },
};

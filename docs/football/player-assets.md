# Фотографии, эмблемы и модель

В шапке профиля откройте «Фото для этой даты». Выберите PNG, JPEG или WebP до 8 МиБ. Файл остаётся в IndexedDB браузера в отдельной базе fm-universe-portraits по ID среза. Кнопка «Вернуть исходное фото» снимает локальную привязку. Изображения не входят в экспорт мира.

Для поставки вместе с проектом поместите изображения под `public/assets/football/`. Пример содержимого словаря footballAssets в [assets.ts](../../src/football/integration/assets.ts) при наличии собственных файлов:

```ts
{
  'portrait-2018': 'players/player-casemiro/2017-18.webp',
  'crest-madrid': 'clubs/club-real-madrid/default.png',
}
```

Укажите `photoAssetId: 'portrait-2018'` в записи игрока в src/data/football/historical/2017-18.ts. Общую фотографию в players.ts используйте только при применимости ко всем датам. Для клуба задайте crestAssetId в clubs.ts либо у команды исторического среза. Флаг и логотип соревнования используют flagAssetId и logoAssetId в catalog.ts с папками countries и competitions.

Порядок выбора портрета — файл пользователя для даты, снимок среза, общий снимок, силуэт с инициалами. Аватар отбрасывает запоздалые ответы и освобождает временный URL. Для отсутствующей эмблемы доступно сокращение клуба.

## Внешность и форма

В [visualProfiles.ts](../../src/data/football/visualProfiles.ts) задайте записи Map. Ключ внешности и seed — appearanceProfileId или playerId. Например, для индивидуальной причёски допустимо `appearances: new Map([['look-2018', { hair: { style: 'short' } }]])` и `appearanceProfileId: 'look-2018'` у среза. seeds хранит числовой seed. При отсутствии записи используется хеш ID игрока. Рост и вес среза имеют приоритет в пределах конструктора.

Для аксессуаров и надписи на форме применяется equipmentProfileId или playerId. В kits укажите ключ домашнего комплекта homeKitId или вратарских goalkeeperKitIds клуба и объект с config и goalkeeper из конструктора. При отсутствии комплекта берётся существующий пресет. Индивидуальные признаки не выводятся из гражданства или фамилии.

[PlayerModelPreview](../../src/components/football/profile/PlayerModelPreview.vue) загружается по кнопке 3D. У него собственные FootballPlayer, PlayerResources и WebGLRenderer с коэффициентом пикселей 1. Кадр зависит от роста и отношения сторон. Поворот доступен мышью и кнопками, центральная кнопка возвращает вид спереди. При выходе освобождаются цикл, наблюдатель размеров, модель, ресурсы и контекст. Ошибка WebGL возвращает портрет.

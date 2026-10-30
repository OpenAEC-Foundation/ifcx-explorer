# Viewer language settings
Goal: Dutch and English viewer UI, automatic browser detection, persistent manual choice, live switching without reloading the model or retained Studio sessions.
Approach: explicit UI catalog and tagged static templates; interpolate project names/data unchanged. Header Auto/Nederlands/English next to theme. Locale-sensitive numbers/currency and document language. Native apps retain their own settings; use Calc existing official language API. No native runtime patches.
- [x] Add tested detection/preference/catalog helpers, safe storage fallback, static-template translation without translating dynamic data.
- [x] Translate viewer/panel UI, add header control and refresh host labels without reloading model/frames.
- [x] Verify browser NL/EN detection, persistence/override, live switch and frame/state retention. Run viewer tests/build; include source in final public snapshot.

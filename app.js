/* ========================================================================
   ORCA STORYTELLING
   MapLibre GL JS + Scrollama integration 
   ======================================================================== */

(function () {
    'use strict';

    /* ── State ────────────────────────────────────────────────────────── */

    let map;
    let scroller;
    let currentScene = -1;
    let closingFinaleActive = false;
    let markersOnMap = [];

    const SCENE_BOUNDS = {
        scene3: { bounds: [[-91.5, 23.0], [6.5, 43.0]], mode: 'transatlantic', pitch: 0, bearing: 0, duration: 1800 },
        scene4: { bounds: [[-10.2, 35.5], [-1.5, 44.4]], mode: 'iberia', pitch: 0, bearing: 0, duration: 1700 },
        scene6: { bounds: [[-5.87, 35.76], [-5.54, 36.04]], mode: 'cohunting', pitch: 16, bearing: 0, duration: 1600 }
    };

    /* ── Map Tile Sources ─────────────────────────────────────────────── */

    // Use a clean, restrained light editorial basemap style
    const MAP_STYLE = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

    /* ── Marker Styles ────────────────────────────────────────────────── */

    const markerColors = {
        geo: '#2e5a6b',
        nature: '#527366',
        bathymetry: '#b85d4b',
        town: '#9e743c',
        almadraba: '#9e743c',
        'transect-a': '#9e743c',
        'transect-b': '#2e5a6b',
        'orca-core': '#9e743c',
        'orca-range': '#527366',
        basin: '#6e5f7a'
    };

    function createMarkerElement(mk) {
        const type = mk.type;
        const label = mk.label;

        // Animated Almadraba trap marker: pulsing dot with no text
        if (type === 'almadraba') {
            const almEl = document.createElement('div');
            almEl.className = 'map-marker map-marker--animated-almadraba';
            almEl.innerHTML = `
                <div class="almadraba-pin-pulse"></div>
                <div class="almadraba-pin-core"></div>
            `;
            return almEl;
        }

        const el = document.createElement('div');
        el.className = 'map-marker';
        
        let customStyles = `
            width: 11px;
            height: 11px;
            border-radius: 50%;
            background: ${markerColors[type] || '#2e5a6b'};
            border: 2px solid #fdfbf7;
            box-shadow: 0 1px 6px rgba(31, 41, 51, 0.25);
            cursor: default;
            transition: transform 0.3s ease;
        `;

        if (type === 'transect-a' || type === 'orca-core') {
            customStyles = `
                width: 12px;
                height: 12px;
                border-radius: 50%;
                background: #9e743c;
                border: 2px solid #fdfbf7;
                box-shadow: 0 0 0 2px rgba(158, 116, 60, 0.25), 0 2px 6px rgba(31, 41, 51, 0.22);
                cursor: default;
                transition: transform 0.3s ease;
            `;
        } else if (type === 'transect-b' || type === 'orca-range') {
            customStyles = `
                width: 12px;
                height: 12px;
                border-radius: 50%;
                background: #527366;
                border: 2px solid #fdfbf7;
                box-shadow: 0 0 0 2px rgba(82, 115, 102, 0.25), 0 2px 6px rgba(31, 41, 51, 0.22);
                cursor: default;
                transition: transform 0.3s ease;
            `;
        } else if (type === 'basin') {
            customStyles = `
                width: 12px;
                height: 12px;
                border-radius: 50%;
                background: #6e5f7a;
                border: 2px solid #fdfbf7;
                box-shadow: 0 1px 6px rgba(31, 41, 51, 0.24);
                cursor: default;
                transition: transform 0.3s ease;
            `;
        }

        el.style.cssText = customStyles;

        if (mk.alwaysShow) {
            const callout = document.createElement('div');
            callout.className = `map-callout map-callout--${mk.anchor || 'bottom'}`;
            const titleSpan = document.createElement('span');
            titleSpan.className = 'map-callout__title';
            titleSpan.textContent = label;
            callout.appendChild(titleSpan);

            if (mk.sublabel) {
                const subSpan = document.createElement('span');
                subSpan.className = 'map-callout__sub';
                subSpan.textContent = mk.sublabel;
                callout.appendChild(subSpan);
            }
            el.appendChild(callout);
            return el;
        }

        // Hover tooltip fallback for secondary markers
        const tooltip = document.createElement('div');
        tooltip.className = 'map-marker-label';
        tooltip.textContent = label;
        tooltip.style.cssText = `
            position: absolute;
            bottom: calc(100% + 8px);
            left: 50%;
            transform: translateX(-50%);
            white-space: nowrap;
            font-family: 'Inter', sans-serif;
            font-size: 0.8125rem;
            font-weight: 500;
            color: #1f2933;
            background: rgba(253, 251, 247, 0.96);
            backdrop-filter: blur(6px);
            padding: 5px 10px;
            border-radius: 6px;
            border: 1px solid rgba(31, 41, 51, 0.18);
            box-shadow: 0 4px 14px rgba(31, 41, 51, 0.12);
            opacity: 0;
            transition: opacity 0.3s ease;
            pointer-events: none;
            z-index: 10;
        `;

        el.appendChild(tooltip);

        el.addEventListener('mouseenter', () => {
            el.style.transform = 'scale(1.3)';
            tooltip.style.opacity = '1';
        });
        el.addEventListener('mouseleave', () => {
            el.style.transform = 'scale(1)';
            tooltip.style.opacity = '0';
        });

        return el;
    }

    /* ── Clear / Set Markers & Contextual Map Key ─────────────────────── */

    function clearMarkers() {
        markersOnMap.forEach(m => m.remove());
        markersOnMap = [];
    }

    function setMarkersForScene(sceneKey) {
        clearMarkers();
        const loc = sceneLocations[sceneKey];
        if (!loc || !loc.markers || loc.markers.length === 0) return;

        loc.markers.forEach(mk => {
            const el = createMarkerElement(mk);
            const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
                .setLngLat([mk.lng, mk.lat])
                .addTo(map);
            markersOnMap.push(marker);
        });
    }

    function getMapPadding(mode) {
        const isDesktop = window.innerWidth > 960;
        if (!isDesktop) {
            const mobileMapHeight = map ? map.getContainer().clientHeight : Math.round(window.innerHeight * 0.38);
            return {
                top: 16,
                bottom: mode === 'iberia' ? Math.max(180, Math.round(mobileMapHeight * 0.48)) : (mode === 'cohunting' ? 78 : 24),
                left: 16,
                right: 24
            };
        }

        const mapWidth = map ? map.getContainer().clientWidth : Math.round(window.innerWidth * 0.4);
        const mapHeight = map ? map.getContainer().clientHeight : window.innerHeight;
        if (mode === 'transatlantic') {
            return {
                top: 25,
                bottom: 85,
                left: 25,
                right: 35
            };
        }
        if (mode === 'iberia') {
            return {
                top: 24,
                bottom: Math.max(220, Math.round(mapHeight * 0.28)),
                left: 36,
                right: 32
            };
        }
        if (mode === 'cohunting') {
            return {
                top: 52,
                bottom: 118,
                left: 34,
                right: Math.min(148, Math.round(mapWidth * 0.30))
            };
        }
        return {
            top: 36,
            bottom: 36,
            left: 24,
            right: Math.min(142, Math.round(mapWidth * 0.28))
        };
    }

    function updateMapLegend(sceneKey) {
        const legendEl = document.getElementById('map-legend');
        if (!legendEl) return;

        if (sceneKey === 'scene2') {
            legendEl.innerHTML = `
                <div class="map-legend__title">Hydrographic Sections · Strait of Gibraltar</div>
                <div class="map-legend__items">
                    <div class="map-legend__item">
                        <span class="map-legend__swatch map-legend__swatch--transect-a"></span>
                        <span><strong>Transect A</strong> — Along-Strait W–E section (6.1°W–5.2°W)</span>
                    </div>
                    <div class="map-legend__item">
                        <span class="map-legend__swatch map-legend__swatch--transect-b"></span>
                        <span><strong>Transect B</strong> — Camarinal Sill S–N section</span>
                    </div>
                </div>
            `;
            legendEl.classList.add('is-visible');
        } else if (sceneKey === 'scene4') {
            legendEl.innerHTML = `
                <div class="map-legend__title">Iberian Orca Detected Habitat · Esteban et al. (2013–2026)</div>
                <div class="map-legend__items">
                    <div class="map-legend__item">
                        <span class="map-legend__swatch map-legend__swatch--orca-core"></span>
                        <span><strong>Core Habitat (Area A)</strong> — Strait &amp; Gulf of Cádiz (all 6 communities)</span>
                    </div>
                    <div class="map-legend__item">
                        <span class="map-legend__swatch map-legend__swatch--orca-range"></span>
                        <span><strong>Seasonal Range (Areas B &amp; C)</strong> — Portugal, Galicia &amp; Biscay (4 communities)</span>
                    </div>
                    <div class="map-legend__item">
                        <span class="map-legend__swatch map-legend__swatch--orca-corridor"></span>
                        <span><strong>Coastal Corridor</strong> — Seasonal bluefin tuna pursuit route</span>
                    </div>
                </div>
            `;
            legendEl.classList.add('is-visible');
        } else if (sceneKey === 'scene5') {
            legendEl.innerHTML = `
                <div class="map-legend__title">Almadraba Trap-Net Harbors · April–June</div>
                <div class="map-legend__items">
                    <div class="map-legend__item">
                        <span class="map-legend__swatch map-legend__swatch--almadraba"></span>
                        <span><strong>Active <em>Almadraba</em> Harbors</strong> — Traditional coastal labyrinth-net traps anchored off <strong>Conil</strong>, <strong>Barbate</strong>, <strong>Zahara de los Atunes</strong> &amp; <strong>Tarifa</strong> to intercept pre-spawning bluefin tuna</span>
                    </div>
                </div>
            `;
            legendEl.classList.add('is-visible');
        } else if (sceneKey === 'scene6') {
            legendEl.innerHTML = `
                <div class="map-legend__title">Co-Hunting Arena · July–August</div>
                <div class="map-legend__items">
                    <div class="map-legend__item">
                        <span class="map-legend__swatch map-legend__swatch--arena"></span>
                        <span><strong>Las Bajas Bank</strong> — Orca patrol (2–50 m)</span>
                    </div>
                    <div class="map-legend__item">
                        <span class="map-legend__swatch map-legend__swatch--fleet"></span>
                        <span><strong>Artisanal fleets</strong> — Tarifa &amp; Tangier boats</span>
                    </div>
                    <div class="map-legend__item">
                        <span class="map-legend__swatch map-legend__swatch--tuna"></span>
                        <span><strong>Tuna exit</strong> — Med → Atlantic (300+ m)</span>
                    </div>
                </div>
            `;
            legendEl.classList.add('is-visible');
        } else {
            legendEl.classList.remove('is-visible');
        }
    }

    /* ── Hydrographic Transects A & B (Scene 2) ───────────────────────── */

    let camarinalLineAdded = false;

    function addCamarinalTransect() {
        if (camarinalLineAdded) {
            ['along-strait-transect-glow', 'along-strait-transect-line',
             'camarinal-transect-glow', 'camarinal-transect-line'].forEach(id => {
                try { map.setLayoutProperty(id, 'visibility', 'visible'); } catch (e) { }
            });
            return;
        }

        // Transect A: Along-Strait W–E ODV Section (6.1°W to 5.2°W)
        map.addSource('along-strait-transect-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'LineString',
                    coordinates: alongStraitTransectCoordinates
                }
            }
        });

        map.addLayer({
            id: 'along-strait-transect-glow',
            type: 'line',
            source: 'along-strait-transect-src',
            paint: {
                'line-color': '#9e743c',
                'line-width': 6,
                'line-opacity': 0.16,
                'line-blur': 2
            }
        });

        map.addLayer({
            id: 'along-strait-transect-line',
            type: 'line',
            source: 'along-strait-transect-src',
            paint: {
                'line-color': '#9e743c',
                'line-width': 2.8,
                'line-opacity': 0.92,
                'line-dasharray': [4, 2]
            }
        });

        // Transect B: Camarinal Sill S–N Cross-Section (Morocco to Spain)
        map.addSource('camarinal-transect-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'LineString',
                    coordinates: camarinalTransectCoordinates
                }
            }
        });

        map.addLayer({
            id: 'camarinal-transect-glow',
            type: 'line',
            source: 'camarinal-transect-src',
            paint: {
                'line-color': '#2e5a6b',
                'line-width': 6,
                'line-opacity': 0.16,
                'line-blur': 2
            }
        });

        map.addLayer({
            id: 'camarinal-transect-line',
            type: 'line',
            source: 'camarinal-transect-src',
            paint: {
                'line-color': '#2e5a6b',
                'line-width': 2.8,
                'line-opacity': 0.94
            }
        });

        camarinalLineAdded = true;
    }

    function hideCamarinalTransect() {
        if (!camarinalLineAdded) return;
        try {
            ['along-strait-transect-glow', 'along-strait-transect-line',
             'camarinal-transect-glow', 'camarinal-transect-line'].forEach(id => {
                map.setLayoutProperty(id, 'visibility', 'none');
            });
        } catch (e) { }
    }

    /* ── Current Circulation: Atlantic, LIW & WMDW (Scene 4) ──────────── */

    let currentLinesAdded = false;

    function addCurrentArrows() {
        if (currentLinesAdded) {
            map.setLayoutProperty('atlantic-current', 'visibility', 'visible');
            map.setLayoutProperty('liw-current', 'visibility', 'visible');
            map.setLayoutProperty('liw-current-glow', 'visibility', 'visible');
            map.setLayoutProperty('wmdw-current', 'visibility', 'visible');
            map.setLayoutProperty('wmdw-current-glow', 'visibility', 'visible');
            return;
        }

        // 1. Atlantic Surface Current (East-flowing: Gulf of Cadiz -> Alboran Sea)
        map.addSource('atlantic-current-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'LineString',
                    coordinates: [
                        [-6.30, 35.96],
                        [-5.95, 35.98],
                        [-5.65, 35.97],
                        [-5.35, 35.94],
                        [-5.00, 35.92],
                        [-4.60, 35.88]
                    ]
                }
            }
        });

        map.addLayer({
            id: 'atlantic-current',
            type: 'line',
            source: 'atlantic-current-src',
            paint: {
                'line-color': '#2e5a6b',
                'line-width': 3.5,
                'line-opacity': 0.85,
                'line-dasharray': [3, 2]
            }
        });

        // 2. LIW — Levantine Intermediate Water (West-flowing: along Spanish slope past Gibraltar/Tarifa)
        map.addSource('liw-current-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'LineString',
                    coordinates: [
                        [-4.70, 36.26],
                        [-5.00, 36.20],
                        [-5.25, 36.16],
                        [-5.36, 36.13],
                        [-5.48, 36.08],
                        [-5.60, 36.01],
                        [-5.755, 35.948],
                        [-5.84, 35.91],
                        [-6.02, 35.88]
                    ]
                }
            }
        });

        map.addLayer({
            id: 'liw-current-glow',
            type: 'line',
            source: 'liw-current-src',
            paint: {
                'line-color': '#9e743c',
                'line-width': 6,
                'line-opacity': 0.18,
                'line-blur': 2
            }
        });

        map.addLayer({
            id: 'liw-current',
            type: 'line',
            source: 'liw-current-src',
            paint: {
                'line-color': '#9e743c',
                'line-width': 3,
                'line-opacity': 0.95,
                'line-dasharray': [4, 2]
            }
        });

        // 3. WMDW — Western Mediterranean Deep Water (West-flowing: along Moroccan slope past Ceuta into Tangier Basin)
        map.addSource('wmdw-current-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'LineString',
                    coordinates: [
                        [-4.60, 35.84],
                        [-4.90, 35.87],
                        [-5.15, 35.90],
                        [-5.316, 35.889], // Past Ceuta
                        [-5.50, 35.88],
                        [-5.65, 35.885],
                        [-5.775, 35.905],
                        [-5.84, 35.88],   // Tangier Basin (TB)
                        [-5.97, 35.86],   // Espartel Sill (ESP)
                        [-6.18, 35.83]
                    ]
                }
            }
        });

        map.addLayer({
            id: 'wmdw-current-glow',
            type: 'line',
            source: 'wmdw-current-src',
            paint: {
                'line-color': '#5b8596',
                'line-width': 6,
                'line-opacity': 0.18,
                'line-blur': 2
            }
        });

        map.addLayer({
            id: 'wmdw-current',
            type: 'line',
            source: 'wmdw-current-src',
            paint: {
                'line-color': '#5b8596',
                'line-width': 3.5,
                'line-opacity': 0.95,
                'line-dasharray': [4, 2]
            }
        });

        currentLinesAdded = true;
    }

    function hideCurrentArrows() {
        if (!currentLinesAdded) return;
        try {
            map.setLayoutProperty('atlantic-current', 'visibility', 'none');
            map.setLayoutProperty('liw-current', 'visibility', 'none');
            map.setLayoutProperty('liw-current-glow', 'visibility', 'none');
            map.setLayoutProperty('wmdw-current', 'visibility', 'none');
            map.setLayoutProperty('wmdw-current-glow', 'visibility', 'none');
        } catch (e) { }
    }

    /* ── Basemap Country / Continent Label Visibility Controls ────────── */
    let countryLabelLayerIds = [];

    function findCountryLabelLayers() {
        if (!map) return;
        const style = map.getStyle();
        if (!style || !style.layers) return;
        countryLabelLayerIds = [];
        style.layers.forEach(layer => {
            if (layer.type !== 'symbol') return;
            const id = (layer.id || '').toLowerCase();
            const srcLayer = (layer['source-layer'] || '').toLowerCase();
            const filterStr = JSON.stringify(layer.filter || '').toLowerCase();

            if (
                id.includes('country') ||
                id.includes('continent') ||
                id.includes('admin0') ||
                id.includes('admin-0') ||
                (srcLayer.includes('place') && (filterStr.includes('country') || filterStr.includes('continent')))
            ) {
                countryLabelLayerIds.push(layer.id);
            }
        });
    }

    function setCountryLabelsVisible(visible) {
        if (!countryLabelLayerIds.length && map) {
            findCountryLabelLayers();
        }
        const val = visible ? 'visible' : 'none';
        countryLabelLayerIds.forEach(id => {
            try {
                map.setLayoutProperty(id, 'visibility', val);
            } catch (e) { /* ignore if not ready */ }
        });
    }

    /* ── Tuna Transatlantic Migration (Scene 3 — zoomed out) ────────── */
    /* Based on electronic tagging tracks from Block et al. (2005) Nature
       and Rooker et al. (2008) Science. Spring inbound (Atlantic → Med)
       and summer outbound (Med → Atlantic) routes. */

    let transatlanticRouteAdded = false;

    function addTransatlanticMigration() {
        if (transatlanticRouteAdded) {
            ['tuna-spring-inbound', 'tuna-spring-inbound-glow', 'tuna-spring-arrows',
             'tuna-summer-return', 'tuna-summer-return-glow', 'tuna-summer-arrows'].forEach(id => {
                try { map.setLayoutProperty(id, 'visibility', 'visible'); } catch (e) { }
            });
            return;
        }

        // Spring inbound: Gulf of Mexico → Florida Straits → North Atlantic → Strait → Balearic Sea (100% open water)
        map.addSource('tuna-spring-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'LineString',
                    coordinates: [
                        [-89.0, 25.8],   // Central Gulf of Mexico spawning grounds
                        [-86.2, 24.4],   // SE Gulf basin
                        [-83.2, 23.85],  // South of Dry Tortugas (mid-channel)
                        [-80.85, 23.95], // Straits of Florida axis
                        [-79.72, 24.80], // Between Florida Keys & Great Bahama Bank
                        [-79.68, 26.00], // North Florida Straits channel
                        [-79.45, 28.20], // Gulf Stream offshore Florida
                        [-77.10, 31.40], // Blake Plateau
                        [-73.10, 34.80], // Offshore Cape Hatteras
                        [-63.50, 38.50], // Sargasso / Gulf Stream extension
                        [-50.00, 41.00], // South of Grand Banks
                        [-36.50, 41.60], // Mid-Atlantic Ridge
                        [-27.50, 41.30], // North of Azores archipelago
                        [-17.80, 38.40], // Iberia Abyssal Plain
                        [-11.40, 36.05], // Offshore Cape St. Vincent
                        [-7.40, 35.94],  // Central Gulf of Cádiz
                        [-5.60, 35.962], // Strait of Gibraltar mid-channel
                        [-4.10, 35.98],  // Central Alborán Sea
                        [-2.00, 36.02],  // East Alborán basin (80 km S of Cabo de Gata)
                        [0.20, 36.75],   // Algerian–Balearic basin
                        [2.10, 37.85],   // South of Ibiza (107 km offshore)
                        [4.60, 38.45]    // Balearic Sea spawning ground (S of Menorca/Mallorca)
                    ]
                }
            }
        });

        map.addLayer({
            id: 'tuna-spring-inbound-glow',
            type: 'line',
            source: 'tuna-spring-src',
            paint: {
                'line-color': '#b85d4b',
                'line-width': ['interpolate', ['linear'], ['zoom'], 1.5, 4, 4.5, 6],
                'line-opacity': 0.14,
                'line-blur': 2
            }
        });

        map.addLayer({
            id: 'tuna-spring-inbound',
            type: 'line',
            source: 'tuna-spring-src',
            paint: {
                'line-color': '#b85d4b',
                'line-width': ['interpolate', ['linear'], ['zoom'], 1.5, 2.0, 4.5, 2.7],
                'line-opacity': 0.9,
                'line-dasharray': [5, 3.5]
            }
        });

        // Directional arrowheads pointing along Spring Inbound path (east towards Med)
        map.addLayer({
            id: 'tuna-spring-arrows',
            type: 'symbol',
            source: 'tuna-spring-src',
            layout: {
                'symbol-placement': 'line',
                'symbol-spacing': 70,
                'icon-image': 'arrow-spring',
                'icon-size': 0.55,
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'icon-rotation-alignment': 'map',
                'icon-keep-upright': false
            }
        });

        // Summer return: Balearic Sea → Strait → North Atlantic foraging grounds (deeper, 290–500 m, 100% open water)
        map.addSource('tuna-summer-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'LineString',
                    coordinates: [
                        [4.60, 38.15],   // Balearic post-spawning basin
                        [1.90, 37.35],   // Algerian basin (148 km S of Ibiza)
                        [-0.50, 36.35],  // Off Oran–Cartagena deep channel
                        [-2.40, 35.90],  // Southern Alborán basin
                        [-4.20, 35.93],  // Western Alborán Sea
                        [-5.60, 35.948], // Strait of Gibraltar deep outflow (290–500 m)
                        [-6.35, 35.89],  // West of Spartel Sill
                        [-7.90, 35.52],  // Outer Gulf of Cádiz
                        [-13.20, 34.85], // Ampere / Horseshoe Abyssal Plain
                        [-23.00, 35.10], // South of Azores (91 km clearance)
                        [-37.00, 36.60], // Central North Atlantic
                        [-50.00, 38.70], // Southeast of Grand Banks
                        [-58.00, 40.60], // Grand Banks / Slope Sea foraging
                        [-65.50, 38.80], // Offshore Georges Bank (350 km SE of Cape Cod)
                        [-72.00, 36.20]  // Offshore Mid-Atlantic Slope Sea
                    ]
                }
            }
        });

        map.addLayer({
            id: 'tuna-summer-return-glow',
            type: 'line',
            source: 'tuna-summer-src',
            paint: {
                'line-color': '#2e5a6b',
                'line-width': ['interpolate', ['linear'], ['zoom'], 1.5, 4, 4.5, 6],
                'line-opacity': 0.14,
                'line-blur': 2
            }
        });

        map.addLayer({
            id: 'tuna-summer-return',
            type: 'line',
            source: 'tuna-summer-src',
            paint: {
                'line-color': '#2e5a6b',
                'line-width': ['interpolate', ['linear'], ['zoom'], 1.5, 2.0, 4.5, 2.7],
                'line-opacity': 0.9,
                'line-dasharray': [4.5, 3.5]
            }
        });

        // Directional arrowheads pointing along Summer Return path (west into Atlantic)
        map.addLayer({
            id: 'tuna-summer-arrows',
            type: 'symbol',
            source: 'tuna-summer-src',
            layout: {
                'symbol-placement': 'line',
                'symbol-spacing': 70,
                'icon-image': 'arrow-summer',
                'icon-size': 0.55,
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'icon-rotation-alignment': 'map',
                'icon-keep-upright': false
            }
        });

        transatlanticRouteAdded = true;
    }

    function hideTransatlanticMigration() {
        if (!transatlanticRouteAdded) return;
        try {
            ['tuna-spring-inbound', 'tuna-spring-inbound-glow', 'tuna-spring-arrows',
             'tuna-summer-return', 'tuna-summer-return-glow', 'tuna-summer-arrows'].forEach(id => {
                map.setLayoutProperty(id, 'visibility', 'none');
            });
        } catch (e) { /* */ }
    }

    /* ── Las Bajas Underwater Plateau Arena (Scenes 4 & 6) ──────────── */
    /* ~3.7 km × 1.9 km (6.9 km²) submarine shoal midway between Tarifa and Tangier
       oriented WSW–ENE along the Camarinal–Majuan sill axis */

    let lasBajasAdded = false;

    function buildShoalContour(centerLng, centerLat, rx, ry, rotDeg, steps) {
        const rad = (rotDeg * Math.PI) / 180;
        const cosR = Math.cos(rad);
        const sinR = Math.sin(rad);
        const pts = [];
        for (let i = 0; i <= steps; i++) {
            const t = (i / steps) * Math.PI * 2;
            // Subtle bathymetric irregularity so it reads as a natural submarine bank
            const mod = 1 + 0.08 * Math.sin(3 * t + 0.6) - 0.05 * Math.cos(2 * t);
            const dx = rx * mod * Math.cos(t);
            const dy = ry * mod * Math.sin(t);
            const lng = centerLng + dx * cosR - dy * sinR;
            const lat = centerLat + dx * sinR + dy * cosR;
            pts.push([Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
        }
        return pts;
    }

    function addLasBajasArena() {
        if (lasBajasAdded) {
            ['las-bajas-outer', 'las-bajas-fill', 'las-bajas-outline', 'las-bajas-glow'].forEach(id => {
                try { map.setLayoutProperty(id, 'visibility', 'visible'); } catch (e) { }
            });
            return;
        }

        const innerRing = buildShoalContour(-5.730, 35.920, 0.024, 0.0105, 16, 24);
        const outerRing = buildShoalContour(-5.730, 35.920, 0.035, 0.016, 16, 24);

        map.addSource('las-bajas-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'Polygon',
                    coordinates: [innerRing]
                },
                properties: {
                    name: 'Las Bajas Bank (6.9 km²)'
                }
            }
        });

        map.addSource('las-bajas-outer-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'Polygon',
                    coordinates: [outerRing]
                }
            }
        });

        map.addLayer({
            id: 'las-bajas-outer',
            type: 'line',
            source: 'las-bajas-outer-src',
            paint: {
                'line-color': '#5b8596',
                'line-width': 1.2,
                'line-opacity': 0.45,
                'line-dasharray': [2, 3]
            }
        });

        map.addLayer({
            id: 'las-bajas-fill',
            type: 'fill',
            source: 'las-bajas-src',
            paint: {
                'fill-color': '#2e5a6b',
                'fill-opacity': 0.16
            }
        });

        map.addLayer({
            id: 'las-bajas-glow',
            type: 'line',
            source: 'las-bajas-src',
            paint: {
                'line-color': '#2e5a6b',
                'line-width': 5,
                'line-opacity': 0.14,
                'line-blur': 2
            }
        });

        map.addLayer({
            id: 'las-bajas-outline',
            type: 'line',
            source: 'las-bajas-src',
            paint: {
                'line-color': '#2e5a6b',
                'line-width': 2,
                'line-opacity': 0.88,
                'line-dasharray': [4, 2.5]
            }
        });

        lasBajasAdded = true;
    }

    function hideLasBajasArena() {
        if (!lasBajasAdded) return;
        try {
            ['las-bajas-outer', 'las-bajas-fill', 'las-bajas-outline', 'las-bajas-glow'].forEach(id => {
                map.setLayoutProperty(id, 'visibility', 'none');
            });
        } catch (e) { /* */ }
    }

    /* ── Co-Hunting Spatial Overlays (Scene 6) ───────────────────────── */
    /* Shows:
       1. Post-spawning summer tuna deep exit (Med → Atlantic, 300+ m) across Las Bajas
       2. Artisanal drop-line boat routes converging from Tarifa (Spain) & Tangier (Morocco) */

    let coHuntingAdded = false;

    function addCoHuntingOverlays() {
        if (coHuntingAdded) {
            ['cohunting-tuna-glow', 'cohunting-tuna-line', 'cohunting-tuna-arrows',
             'cohunting-fleets-glow', 'cohunting-fleets-line', 'cohunting-fleets-arrows'].forEach(id => {
                try { map.setLayoutProperty(id, 'visibility', 'visible'); } catch (e) { }
            });
            return;
        }

        // 1. Westward post-spawning tuna outflow at 300+ m across Las Bajas
        map.addSource('cohunting-tuna-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'LineString',
                    coordinates: [
                        [-5.44, 35.958],
                        [-5.58, 35.942],
                        [-5.73, 35.920], // Crosses Las Bajas plateau
                        [-5.87, 35.898],
                        [-6.01, 35.875]
                    ]
                }
            }
        });

        map.addLayer({
            id: 'cohunting-tuna-glow',
            type: 'line',
            source: 'cohunting-tuna-src',
            paint: {
                'line-color': '#2e5a6b',
                'line-width': 6,
                'line-opacity': 0.14,
                'line-blur': 2
            }
        });

        map.addLayer({
            id: 'cohunting-tuna-line',
            type: 'line',
            source: 'cohunting-tuna-src',
            paint: {
                'line-color': '#2e5a6b',
                'line-width': 2.8,
                'line-opacity': 0.9,
                'line-dasharray': [5, 3.5]
            }
        });

        map.addLayer({
            id: 'cohunting-tuna-arrows',
            type: 'symbol',
            source: 'cohunting-tuna-src',
            layout: {
                'symbol-placement': 'line',
                'symbol-spacing': 75,
                'icon-image': 'arrow-summer',
                'icon-size': 0.55,
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'icon-rotation-alignment': 'map',
                'icon-keep-upright': false
            }
        });

        // 2. Artisanal drop-line fleets from Tarifa Port (Spain) & Tangier Port (Morocco)
        map.addSource('cohunting-fleets-src', {
            type: 'geojson',
            data: {
                type: 'FeatureCollection',
                features: [
                    {
                        type: 'Feature',
                        properties: { port: 'Tarifa' },
                        geometry: {
                            type: 'LineString',
                            coordinates: [
                                [-5.606, 36.011], // Tarifa Port
                                [-5.658, 35.968],
                                [-5.716, 35.926]  // NE rim of Las Bajas
                            ]
                        }
                    },
                    {
                        type: 'Feature',
                        properties: { port: 'Tangier' },
                        geometry: {
                            type: 'LineString',
                            coordinates: [
                                [-5.805, 35.789], // Tangier Port
                                [-5.772, 35.852],
                                [-5.736, 35.912]  // SW rim of Las Bajas
                            ]
                        }
                    }
                ]
            }
        });

        map.addLayer({
            id: 'cohunting-fleets-glow',
            type: 'line',
            source: 'cohunting-fleets-src',
            paint: {
                'line-color': '#9e743c',
                'line-width': 5,
                'line-opacity': 0.14,
                'line-blur': 2
            }
        });

        map.addLayer({
            id: 'cohunting-fleets-line',
            type: 'line',
            source: 'cohunting-fleets-src',
            paint: {
                'line-color': '#9e743c',
                'line-width': 2.2,
                'line-opacity': 0.92,
                'line-dasharray': [2, 2.5]
            }
        });

        map.addLayer({
            id: 'cohunting-fleets-arrows',
            type: 'symbol',
            source: 'cohunting-fleets-src',
            layout: {
                'symbol-placement': 'line',
                'symbol-spacing': 60,
                'icon-image': 'arrow-fleet',
                'icon-size': 0.5,
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'icon-rotation-alignment': 'map',
                'icon-keep-upright': false
            }
        });

        coHuntingAdded = true;
    }

    function hideCoHuntingOverlays() {
        if (!coHuntingAdded) return;
        try {
            ['cohunting-tuna-glow', 'cohunting-tuna-line', 'cohunting-tuna-arrows',
             'cohunting-fleets-glow', 'cohunting-fleets-line', 'cohunting-fleets-arrows'].forEach(id => {
                map.setLayoutProperty(id, 'visibility', 'none');
            });
        } catch (e) { /* */ }
    }

    /* ── Local Spring Tuna Route through the Strait (Scenes 4 & 5) ───── */

    let migrationRouteAdded = false;

    function addMigrationRoute() {
        if (migrationRouteAdded) {
            map.setLayoutProperty('tuna-route', 'visibility', 'visible');
            map.setLayoutProperty('tuna-route-glow', 'visibility', 'visible');
            return;
        }

        map.addSource('tuna-route-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'LineString',
                    coordinates: [
                        [-7.0, 35.82],
                        [-6.35, 35.89],
                        [-5.90, 35.93],
                        [-5.73, 35.92],
                        [-5.58, 35.955],
                        [-5.30, 35.98],
                        [-4.80, 36.04],
                        [-4.10, 36.15]
                    ]
                }
            }
        });

        map.addLayer({
            id: 'tuna-route-glow',
            type: 'line',
            source: 'tuna-route-src',
            paint: {
                'line-color': '#b85d4b',
                'line-width': 6,
                'line-opacity': 0.12,
                'line-blur': 3
            }
        });

        map.addLayer({
            id: 'tuna-route',
            type: 'line',
            source: 'tuna-route-src',
            paint: {
                'line-color': '#b85d4b',
                'line-width': 2.4,
                'line-opacity': 0.85,
                'line-dasharray': [4, 3]
            }
        });

        migrationRouteAdded = true;
    }

    function hideMigrationRoute() {
        if (!migrationRouteAdded) return;
        try {
            map.setLayoutProperty('tuna-route', 'visibility', 'none');
            map.setLayoutProperty('tuna-route-glow', 'visibility', 'none');
        } catch (e) { /* */ }
    }

    /* ── Almadraba Zones (Scene 6) ───────────────────────────────────── */

    let almadrabaAdded = false;

    function addAlmadrabaZones() {
        if (almadrabaAdded) {
            map.setLayoutProperty('almadraba-zones', 'visibility', 'visible');
            return;
        }

        const almadrabaPoints = [
            [-6.092, 36.289],
            [-5.926, 36.19],
            [-5.862, 36.14],
            [-5.62, 36.02]
        ];

        map.addSource('almadraba-src', {
            type: 'geojson',
            data: {
                type: 'FeatureCollection',
                features: almadrabaPoints.map(coord => ({
                    type: 'Feature',
                    geometry: { type: 'Point', coordinates: coord }
                }))
            }
        });

        map.addLayer({
            id: 'almadraba-zones',
            type: 'circle',
            source: 'almadraba-src',
            paint: {
                'circle-radius': 14,
                'circle-color': 'rgba(158, 116, 60, 0.16)',
                'circle-stroke-color': '#9e743c',
                'circle-stroke-width': 2,
                'circle-blur': 0.25
            }
        });

        almadrabaAdded = true;
    }

    function hideAlmadrabaZones() {
        if (!almadrabaAdded) return;
        try {
            map.setLayoutProperty('almadraba-zones', 'visibility', 'none');
        } catch (e) { /* */ }
    }

    /* ── Conil Archival Feature (Scene 7 / Closing — animated pin only) ─ */

    let conilMarker = null;

    function showConilMapFeature() {
        if (!map) return;
        removeConilMapFeature();

        const el = document.createElement('div');
        el.className = 'conil-map-pin';
        el.innerHTML = `
            <div class="conil-pin-pulse"></div>
            <div class="conil-pin-core"></div>
        `;

        conilMarker = new maplibregl.Marker({ element: el })
            .setLngLat([-6.092, 36.289])
            .addTo(map);
    }

    function removeConilMapFeature() {
        if (conilMarker) {
            conilMarker.remove();
            conilMarker = null;
        }
    }

    /* ── Iberian Killer Whale Detected Habitat Zones (Scene 4) ────────── */
    /* Literature: Esteban et al. (2013, 2016a, 2022, 2026) */

    let orcaHabitatAdded = false;

    function addOrcaHabitatZones() {
        if (orcaHabitatAdded) {
            ['orca-corridor-glow', 'orca-corridor-line',
             'orca-habitat-fill', 'orca-habitat-glow', 'orca-habitat-outline'].forEach(id => {
                try { map.setLayoutProperty(id, 'visibility', 'visible'); } catch (e) { }
            });
            return;
        }

        // 1. Coastal Atlantic–Strait migration corridor
        map.addSource('orca-corridor-src', {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: {
                    type: 'LineString',
                    coordinates: iberianOrcaCorridorCoordinates
                }
            }
        });

        map.addLayer({
            id: 'orca-corridor-glow',
            type: 'line',
            source: 'orca-corridor-src',
            paint: {
                'line-color': '#3d6b7d',
                'line-width': 5,
                'line-opacity': 0.14,
                'line-blur': 2
            }
        });

        map.addLayer({
            id: 'orca-corridor-line',
            type: 'line',
            source: 'orca-corridor-src',
            paint: {
                'line-color': '#3d6b7d',
                'line-width': 2.0,
                'line-opacity': 0.8,
                'line-dasharray': [3, 3]
            }
        });

        // 2. Documented habitat polygons (Core Area A vs Seasonal Range Areas B & C)
        map.addSource('orca-habitat-src', {
            type: 'geojson',
            data: iberianOrcaHabitatZones
        });

        map.addLayer({
            id: 'orca-habitat-fill',
            type: 'fill',
            source: 'orca-habitat-src',
            paint: {
                'fill-color': [
                    'match',
                    ['get', 'tier'],
                    'core', '#9e743c',
                    '#527366'
                ],
                'fill-opacity': [
                    'match',
                    ['get', 'tier'],
                    'core', 0.22,
                    0.18
                ]
            }
        });

        map.addLayer({
            id: 'orca-habitat-glow',
            type: 'line',
            source: 'orca-habitat-src',
            paint: {
                'line-color': [
                    'match',
                    ['get', 'tier'],
                    'core', '#9e743c',
                    '#527366'
                ],
                'line-width': 5,
                'line-opacity': 0.16,
                'line-blur': 2
            }
        });

        map.addLayer({
            id: 'orca-habitat-outline',
            type: 'line',
            source: 'orca-habitat-src',
            paint: {
                'line-color': [
                    'match',
                    ['get', 'tier'],
                    'core', '#9e743c',
                    '#527366'
                ],
                'line-width': 2.0,
                'line-opacity': 0.9
            }
        });

        orcaHabitatAdded = true;
    }

    function hideOrcaHabitatZones() {
        if (!orcaHabitatAdded) return;
        try {
            ['orca-corridor-glow', 'orca-corridor-line',
             'orca-habitat-fill', 'orca-habitat-glow', 'orca-habitat-outline'].forEach(id => {
                map.setLayoutProperty(id, 'visibility', 'none');
            });
        } catch (e) { }
    }

    /* ── Scene Transition Handler ─────────────────────────────────────── */

    function onSceneEnter(response) {
        const el = response.element;
        const idx = response.index;

        // Update active card styling
        document.querySelectorAll('.step').forEach(s => s.classList.remove('is-active'));
        el.classList.add('is-active');

        // Update navigation dots
        document.querySelectorAll('.scene-nav__dot').forEach((dot, i) => {
            dot.classList.toggle('is-active', i === idx);
        });

        currentScene = idx;

        // Read map camera from data attributes
        const lng = parseFloat(el.dataset.lng);
        const lat = parseFloat(el.dataset.lat);
        const zoom = parseFloat(el.dataset.zoom);
        const pitch = parseFloat(el.dataset.pitch || 0);
        const bearing = parseFloat(el.dataset.bearing || 0);
        const speed = parseFloat(el.dataset.speed || 0.8);

        const sceneKeys = ['scene1', 'scene2', 'scene3', 'scene4', 'scene5', 'scene6', 'closing'];
        const sceneKey = sceneKeys[idx] || '';

        const fitCfg = SCENE_BOUNDS[sceneKey];
        if (fitCfg) {
            map.fitBounds(fitCfg.bounds, {
                padding: getMapPadding(fitCfg.mode),
                pitch: fitCfg.pitch,
                bearing: fitCfg.bearing,
                duration: fitCfg.duration,
                essential: true
            });
        } else if (sceneKey === 'closing' && closingFinaleActive) {
            const finaleLoc = sceneLocations.closingFinale;
            map.flyTo({
                center: finaleLoc.center,
                zoom: finaleLoc.zoom,
                pitch: finaleLoc.pitch,
                bearing: finaleLoc.bearing,
                padding: getMapPadding('default'),
                speed: speed,
                curve: 1.42,
                essential: true
            });
        } else if (!isNaN(lng) && !isNaN(lat) && !isNaN(zoom)) {
            map.flyTo({
                center: [lng, lat],
                zoom: zoom,
                pitch: pitch,
                bearing: bearing,
                padding: getMapPadding('default'),
                speed: speed,
                curve: 1.42,
                essential: true
            });
        } else if (sceneLocations[sceneKey]) {
            const loc = sceneLocations[sceneKey];
            map.flyTo({
                center: loc.center,
                zoom: loc.zoom,
                pitch: loc.pitch || 0,
                bearing: loc.bearing || 0,
                padding: getMapPadding('default'),
                speed: speed,
                curve: 1.42,
                essential: true
            });
        }

        // Scene-specific overlays
        hideCamarinalTransect();
        hideCurrentArrows();
        hideMigrationRoute();
        hideTransatlanticMigration();
        hideAlmadrabaZones();
        hideLasBajasArena();
        hideOrcaHabitatZones();
        hideCoHuntingOverlays();
        removeConilMapFeature();
        updateMapLegend(sceneKey);
        setCountryLabelsVisible(sceneKey !== 'scene3');

        setMarkersForScene(sceneKey === 'closing' && closingFinaleActive ? 'closingFinale' : sceneKey);

        switch (sceneKey) {
            case 'scene2':
                addCamarinalTransect();
                break;
            case 'scene3':
                addTransatlanticMigration();
                break;
            case 'scene4':
                addOrcaHabitatZones();
                addLasBajasArena();
                setTimeout(() => Charts.redraw(), 450);
                break;
            case 'scene5':
                addAlmadrabaZones();
                break;
            case 'scene6':
                addLasBajasArena();
                addCoHuntingOverlays();
                setTimeout(() => Charts.redraw(), 450);
                break;
            case 'closing':
                if (!closingFinaleActive) {
                    showConilMapFeature();
                }
                break;
        }
    }

    function applyClosingFinaleState(isFinale) {
        if (closingFinaleActive === isFinale) return;
        closingFinaleActive = isFinale;
        if (currentScene !== 6 || !map) return;

        if (isFinale) {
            removeConilMapFeature();
            setMarkersForScene('closingFinale');
            const finaleLoc = sceneLocations.closingFinale;
            map.flyTo({
                center: finaleLoc.center,
                zoom: finaleLoc.zoom,
                pitch: finaleLoc.pitch,
                bearing: finaleLoc.bearing,
                padding: getMapPadding('default'),
                speed: 0.6,
                curve: 1.42,
                essential: true
            });
        } else {
            clearMarkers();
            showConilMapFeature();
            const conilLoc = sceneLocations.closing;
            map.flyTo({
                center: conilLoc.center,
                zoom: conilLoc.zoom,
                pitch: conilLoc.pitch,
                bearing: conilLoc.bearing,
                padding: getMapPadding('default'),
                speed: 0.6,
                curve: 1.42,
                essential: true
            });
        }
    }

    /* ── Progress Bar ─────────────────────────────────────────────────── */

    function updateProgress() {
        const scrollTop = window.scrollY;
        const docHeight = document.body.scrollHeight - window.innerHeight;
        const progress = Math.min(scrollTop / docHeight * 100, 100);
        document.getElementById('progress-fill').style.width = progress + '%';
    }

    /* ── Init ─────────────────────────────────────────────────────────── */

    function init() {
        // Initialise MapLibre map
        map = new maplibregl.Map({
            container: 'map',
            style: MAP_STYLE,
            center: [-5.6, 35.9],
            zoom: 3.5,
            pitch: 0,
            bearing: 0,
            interactive: false,
            attributionControl: false,
            fadeDuration: 0
        });

        map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

        map.on('load', () => {
            // Register route directional arrow icons
            function createArrowImage(color) {
                const size = 32;
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = color;
                ctx.strokeStyle = 'rgba(253, 251, 247, 0.92)';
                ctx.lineWidth = 1.5;
                ctx.lineJoin = 'round';
                ctx.beginPath();
                ctx.moveTo(5, 6);
                ctx.lineTo(27, 16);
                ctx.lineTo(5, 26);
                ctx.lineTo(11, 16);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                return ctx.getImageData(0, 0, size, size);
            }

            try {
                map.addImage('arrow-spring', createArrowImage('#b85d4b'));
                map.addImage('arrow-summer', createArrowImage('#2e5a6b'));
                map.addImage('arrow-fleet', createArrowImage('#9e743c'));
            } catch (e) {
                console.warn('Arrow registration error:', e);
            }

            // Identify basemap country/place label layers for scene toggling
            findCountryLabelLayers();

            // Hide loader
            document.getElementById('loader').classList.add('is-hidden');

            // Show scene nav
            document.getElementById('scene-nav').classList.add('is-visible');

            // Draw all charts
            Charts.initAll();

            // Init Scrollama
            scroller = scrollama();
            scroller
                .setup({
                    step: '#story .step',
                    offset: 0.5,
                    debug: false
                })
                .onStepEnter(onSceneEnter)
                .onStepExit((response) => {
                    if (response.index === 0 && response.direction === 'up') {
                        document.querySelectorAll('.scene-nav__dot').forEach(dot => {
                            dot.classList.remove('is-active');
                        });
                        currentScene = -1;
                    }
                });

            // Scroll progress
            window.addEventListener('scroll', updateProgress, { passive: true });

            // Scene nav dot clicks
            document.querySelectorAll('.scene-nav__dot').forEach(dot => {
                dot.addEventListener('click', () => {
                    const sceneIdx = parseInt(dot.dataset.scene, 10);
                    const target = document.querySelectorAll('.step')[sceneIdx];
                    if (target) {
                        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                });
            });

            // Click on Conil archival card to focus Conil on the map
            const conilCard = document.getElementById('card-conil');
            if (conilCard) {
                conilCard.style.cursor = 'pointer';
                conilCard.title = 'Click to focus Conil on the map';
                conilCard.addEventListener('click', () => {
                    if (map) {
                        closingFinaleActive = false;
                        clearMarkers();
                        map.flyTo({
                            center: [-6.092, 36.289],
                            zoom: 10.2,
                            pitch: 24,
                            bearing: -10,
                            essential: true
                        });
                        showConilMapFeature();
                    }
                });
            }

            // Observe "Let us never forget our bond with wildlife." finale section
            // to zoom out from Conil back to the initial Strait of Gibraltar view
            const closingFinaleEl = document.getElementById('closing-finale');
            if (closingFinaleEl && 'IntersectionObserver' in window) {
                const finaleObserver = new IntersectionObserver((entries) => {
                    entries.forEach(entry => {
                        if (entry.isIntersecting) {
                            applyClosingFinaleState(true);
                        } else if (entry.boundingClientRect.top > 0) {
                            applyClosingFinaleState(false);
                        }
                    });
                }, {
                    root: null,
                    rootMargin: '0px 0px -35% 0px',
                    threshold: 0
                });
                finaleObserver.observe(closingFinaleEl);
            }

            // Resize handler
            let resizeTimer;
            window.addEventListener('resize', () => {
                clearTimeout(resizeTimer);
                resizeTimer = setTimeout(() => {
                    scroller.resize();
                    Charts.redraw();
                    if (map) {
                        map.resize();
                        const sceneKeys = ['scene1', 'scene2', 'scene3', 'scene4', 'scene5', 'scene6', 'closing'];
                        const activeKey = sceneKeys[currentScene] || '';
                        const fitCfg = SCENE_BOUNDS[activeKey];
                        if (fitCfg) {
                            map.fitBounds(fitCfg.bounds, {
                                padding: getMapPadding(fitCfg.mode),
                                pitch: fitCfg.pitch,
                                bearing: fitCfg.bearing,
                                duration: 400
                            });
                        }
                    }
                }, 250);
            });
        });

        map.on('error', (e) => {
            console.warn('Map error:', e);
            // Still hide loader on error so the story is readable
            document.getElementById('loader').classList.add('is-hidden');
        });
    }

    /* ── Lazy Media Fallback (IntersectionObserver) ───────────────────── */

    function initLazyMedia() {
        const supportsLazyMedia = Object.hasOwn(HTMLMediaElement.prototype, 'loading');
        if (supportsLazyMedia) return;

        const lazyMediaElements = document.querySelectorAll(
            'video[loading="lazy"], audio[loading="lazy"][controls]'
        );

        const mediaObserver = new IntersectionObserver(
            (entries, observer) => {
                for (const entry of entries) {
                    if (!entry.isIntersecting) continue;
                    const media = entry.target;

                    if (media.dataset.poster) {
                        media.poster = media.dataset.poster;
                        delete media.dataset.poster;
                    }
                    if (media.dataset.preload) {
                        media.preload = media.dataset.preload;
                        delete media.dataset.preload;
                    }
                    media.load();
                    observer.unobserve(media);
                }
            },
            { rootMargin: '200px 0px' }
        );

        for (const media of lazyMediaElements) {
            if (media.hasAttribute('poster')) {
                media.dataset.poster = media.getAttribute('poster');
                media.removeAttribute('poster');
            }
            if (media.hasAttribute('preload') && media.getAttribute('preload') !== 'none') {
                media.dataset.preload = media.getAttribute('preload');
            }
            media.preload = 'none';
            mediaObserver.observe(media);
        }
    }

    /* ── Boot ─────────────────────────────────────────────────────────── */

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            initLazyMedia();
            init();
        });
    } else {
        initLazyMedia();
        init();
    }

})();

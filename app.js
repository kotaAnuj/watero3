// =========================================================
// 🎯 IoT Water Management System - Complete Application
// Version: 2.0
// Author: IoT Team
// =========================================================

// ========== CORE STORAGE & NOTIFICATIONS ==========
const Core = {
    STORAGE_KEY: 'iot_system_v2',
    
    init() {
        console.log('🚀 Initializing IoT System...');
        this.loadFromStorage();
    },
    
    showNotification(message, type = 'info', duration = 3000) {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        notification.style.animation = 'slideIn 0.3s ease';
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => notification.remove(), 300);
        }, duration);
    },
    
    saveToStorage() {
        const data = {
            devices: DeviceManager.getAllDevices(),
            gateWalls: GateWallManager.getAllGateWalls(),
            pipelines: PipelineManager.getAllPipelines(),
            timestamp: new Date().toISOString()
        };
        
        try {
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
            console.log('💾 Data saved to storage');
        } catch (e) {
            console.error('❌ Storage error:', e);
            this.showNotification('Storage error: ' + e.message, 'error');
        }
    },
    
    loadFromStorage() {
        try {
            const data = localStorage.getItem(this.STORAGE_KEY);
            if (data) {
                return JSON.parse(data);
            }
        } catch (e) {
            console.error('❌ Load error:', e);
        }
        return null;
    },
    
    exportData() {
        const data = {
            devices: DeviceManager.getAllDevices(),
            gateWalls: GateWallManager.getAllGateWalls(),
            pipelines: PipelineManager.getAllPipelines(),
            timestamp: new Date().toISOString(),
            version: '2.0'
        };
        
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `iot-data-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        this.showNotification('✅ Data exported successfully!', 'success');
    },
    
    importData(jsonData) {
        try {
            const data = JSON.parse(jsonData);
            
            if (!confirm('⚠️ This will clear all existing data. Continue?')) return;
            
            DeviceManager.clearAll();
            GateWallManager.clearAll();
            PipelineManager.clearAll();
            
            if (data.devices) data.devices.forEach(d => DeviceManager.addDevice(d, false));
            if (data.gateWalls) data.gateWalls.forEach(gw => GateWallManager.addGateWall(gw, false));
            if (data.pipelines) data.pipelines.forEach(p => PipelineManager.addPipeline(p, false));
            
            this.saveToStorage();
            this.showNotification('✅ Data imported successfully!', 'success');
            HierarchySearch.buildHierarchy();
            location.reload();
        } catch (e) {
            this.showNotification('❌ Import failed: ' + e.message, 'error');
        }
    }
};

// ========== DEVICE MANAGER ==========
const DeviceManager = {
    devices: [],
    markers: {},
    
    icons: {
        ohsr: L.icon({
            iconUrl: 'data:image/svg+xml;base64,' + btoa(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#2196F3" stroke="white" stroke-width="2"/><text x="16" y="22" font-size="14" fill="white" text-anchor="middle" font-weight="bold">T</text></svg>'
            ),
            iconSize: [32, 32],
            popupAnchor: [0, -16]
        }),
        gateway: L.icon({
            iconUrl: 'data:image/svg+xml;base64,' + btoa(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="3" y="3" width="26" height="26" rx="4" fill="#4CAF50" stroke="white" stroke-width="2"/><text x="16" y="22" font-size="14" fill="white" text-anchor="middle" font-weight="bold">G</text></svg>'
            ),
            iconSize: [32, 32],
            popupAnchor: [0, -16]
        })
    },
    
    init() {
        const saved = Core.loadFromStorage();
        if (saved && saved.devices) {
            saved.devices.forEach(d => this.addDevice(d, false));
        }
        console.log(`✅ Loaded ${this.devices.length} devices`);
    },
    
    addDevice(device, save = true) {
        if (!device.id || !device.name || device.latitude === undefined || device.longitude === undefined) {
            Core.showNotification('❌ Missing required device fields', 'error');
            return false;
        }
        
        if (this.devices.find(d => d.id === device.id)) {
            Core.showNotification('⚠️ Device ID already exists', 'warning');
            return false;
        }
        
        const deviceObj = {
            id: device.id,
            name: device.name,
            type: device.type || 'ohsr',
            country: device.country || 'India',
            state: device.state || '',
            district: device.district || '',
            mandal: device.mandal || '',
            habitation: device.habitation || '',
            latitude: parseFloat(device.latitude),
            longitude: parseFloat(device.longitude),
            altitude: parseFloat(device.altitude || 0),
            capacity: parseFloat(device.capacity || 1000),
            createdAt: device.createdAt || new Date().toISOString(),
            history: device.history || []
        };
        
        this.devices.push(deviceObj);
        
        const icon = this.icons[deviceObj.type] || this.icons.ohsr;
        const marker = L.marker([deviceObj.latitude, deviceObj.longitude], { icon })
            .bindPopup(this.createPopup(deviceObj))
            .addTo(window.map);
        
        marker.on('click', () => this.showDetails(deviceObj.id));
        this.markers[deviceObj.id] = marker;
        
        if (save) {
            Core.saveToStorage();
            Core.showNotification(`✅ Device "${deviceObj.name}" added!`, 'success');
            HierarchySearch.buildHierarchy();
        }
        
        return true;
    },
    
    createPopup(device) {
        const history = device.history && device.history[device.history.length - 1];
        const waterLevel = history ? history.waterLevel : 'N/A';
        
        return `
            <div style="min-width: 240px;">
                <strong style="font-size: 14px;">${device.name}</strong><br>
                <small style="color: #666;">ID: ${device.id}</small><br>
                <small style="color: #666;">Type: ${device.type.toUpperCase()}</small><br>
                <small style="color: #666;">Location: ${device.habitation || device.mandal || device.district || 'N/A'}</small><br>
                <small style="color: #666;">Water Level: ${waterLevel}m</small><br>
                <div style="margin-top: 10px; display: flex; gap: 6px;">
                    <button onclick="DeviceManager.showDetails('${device.id}')" 
                        style="flex: 1; padding: 8px; background: #1a73e8; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 600;">
                        View Details
                    </button>
                </div>
            </div>
        `;
    },
    
    showDetails(deviceId) {
        const device = this.devices.find(d => d.id === deviceId);
        if (!device) return;
        
        const panel = document.getElementById('detailsPanel');
        const header = document.getElementById('panelHeader');
        const title = document.getElementById('panelTitle');
        const content = document.getElementById('panelContent');
        const tabs = document.getElementById('panelTabs');
        
        header.classList.remove('gatewall', 'pipeline');
        title.textContent = `📱 ${device.name}`;
        tabs.style.display = 'flex';
        
        const history = device.history || [];
        const latest = history[history.length - 1] || {};
        
        content.innerHTML = `
            <!-- STATIC TAB -->
            <div class="panel-section" id="tab-static">
                <div class="section-header">
                    <h3>📋 Device Information</h3>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Device ID:</span>
                    <span class="detail-value">${device.id}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Device Type:</span>
                    <span class="detail-value">${device.type.toUpperCase()}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Capacity:</span>
                    <span class="detail-value">${device.capacity} L</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Status:</span>
                    <span class="status-badge status-active">🟢 Active</span>
                </div>
            </div>
            
            <div class="panel-section">
                <div class="section-header">
                    <h3>📍 Location Details</h3>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Country:</span>
                    <span class="detail-value">${device.country}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">State:</span>
                    <span class="detail-value">${device.state || 'N/A'}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">District:</span>
                    <span class="detail-value">${device.district || 'N/A'}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Mandal:</span>
                    <span class="detail-value">${device.mandal || 'N/A'}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Habitation:</span>
                    <span class="detail-value">${device.habitation || 'N/A'}</span>
                </div>
            </div>
            
            <div class="panel-section">
                <div class="section-header">
                    <h3>🗺️ Coordinates</h3>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Latitude:</span>
                    <span class="detail-value">${device.latitude.toFixed(6)}°</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Longitude:</span>
                    <span class="detail-value">${device.longitude.toFixed(6)}°</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Altitude:</span>
                    <span class="detail-value">${device.altitude}m</span>
                </div>
            </div>
            
            <!-- LIVE DATA TAB -->
            <div class="panel-section" id="tab-live" style="display: none;">
                <div class="section-header">
                    <h3>📊 Live Data</h3>
                </div>
                <div class="detail-row">
                    <span class="detail-label">💧 Water Level:</span>
                    <span class="detail-value">${latest.waterLevel || 'N/A'}m</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">🔽 Pressure:</span>
                    <span class="detail-value">${latest.pressure || 'N/A'} PSI</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">💧 Flow Rate:</span>
                    <span class="detail-value">${latest.flowRate || 'N/A'} L/min</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">🧪 pH Level:</span>
                    <span class="detail-value">${latest.phLevel || 'N/A'}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">🌡️ Temperature:</span>
                    <span class="detail-value">${latest.temperature || 'N/A'}°C</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">📝 Status:</span>
                    <span class="detail-value">${latest.status || 'active'}</span>
                </div>
                <div class="detail-row">
                                       <span class="detail-label">🕐 Last Update:</span>
                    <span class="detail-value">${latest.timestamp ? new Date(latest.timestamp).toLocaleString() : 'Never'}</span>
                </div>
            </div>
            
            <!-- HISTORY TAB -->
            <div class="panel-section" id="tab-history" style="display: none;">
                <button class="btn btn-primary" onclick="showHistoryModal('${deviceId}')">📈 View Full History</button>
                <div class="info-text" style="margin-top: 12px;">
                    📊 Click above to view complete history, apply filters, and export as CSV
                </div>
            </div>
        `;
        
        panel.classList.add('active');
        window.map.setView([device.latitude, device.longitude], 16);
        if (this.markers[device.id]) {
            this.markers[device.id].openPopup();
        }
    },
    
    deleteDevice(deviceId) {
        if (!confirm('🗑️ Delete this device? This action cannot be undone.')) return;
        
        const idx = this.devices.findIndex(d => d.id === deviceId);
        if (idx > -1) {
            if (this.markers[deviceId]) {
                window.map.removeLayer(this.markers[deviceId]);
                delete this.markers[deviceId];
            }
            
            PipelineManager.removeDeviceConnections(deviceId);
            const name = this.devices[idx].name;
            this.devices.splice(idx, 1);
            Core.saveToStorage();
            Core.showNotification(`✅ Device "${name}" deleted`, 'info');
            HierarchySearch.buildHierarchy();
            closeDetailsPanel();
        }
    },
    
    getAllDevices() {
        return this.devices;
    },
    
    clearAll() {
        Object.values(this.markers).forEach(m => window.map.removeLayer(m));
        this.devices = [];
        this.markers = {};
    }
};

// ========== GATE WALL MANAGER ==========
const GateWallManager = {
    gateWalls: [],
    markers: {},
    
    icons: {
        straight: L.divIcon({
            html: '<div style="background: #9C27B0; width: 36px; height: 36px; border-radius: 6px; border: 3px solid white; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px rgba(0,0,0,0.3); font-weight: bold; color: white; font-size: 16px;">S</div>',
            iconSize: [36, 36],
            className: ''
        }),
        't-junction': L.divIcon({
            html: '<div style="background: #FF5722; width: 36px; height: 36px; border-radius: 6px; border: 3px solid white; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px rgba(0,0,0,0.3); font-weight: bold; color: white; font-size: 16px;">T</div>',
            iconSize: [36, 36],
            className: ''
        }),
        cross: L.divIcon({
            html: '<div style="background: #00BCD4; width: 36px; height: 36px; border-radius: 6px; border: 3px solid white; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px rgba(0,0,0,0.3); font-weight: bold; color: white; font-size: 16px;">C</div>',
            iconSize: [36, 36],
            className: ''
        })
    },
    
    flowDirections: {
        NONE: 'none',
        LEFT: 'left',
        RIGHT: 'right',
        STRAIGHT: 'straight',
        ALL: 'all'
    },
    
    init() {
        const saved = Core.loadFromStorage();
        if (saved && saved.gateWalls) {
            saved.gateWalls.forEach(gw => this.addGateWall(gw, false));
        }
        this.startSimulation();
        console.log(`✅ Loaded ${this.gateWalls.length} gate walls`);
    },
    
    addGateWall(gateWall, save = true) {
        if (!gateWall.name || gateWall.latitude === undefined || gateWall.longitude === undefined) {
            Core.showNotification('❌ Missing required gate wall fields', 'error');
            return false;
        }
        
        if (!gateWall.id) {
            gateWall.id = 'gw_' + Date.now();
        }
        
        if (this.gateWalls.find(gw => gw.id === gateWall.id)) {
            Core.showNotification('⚠️ Gate wall ID already exists', 'warning');
            return false;
        }
        
        const gwObj = {
            id: gateWall.id,
            name: gateWall.name,
            type: gateWall.type || 'straight',
            country: gateWall.country || 'India',
            state: gateWall.state || '',
            district: gateWall.district || '',
            mandal: gateWall.mandal || '',
            habitation: gateWall.habitation || '',
            latitude: parseFloat(gateWall.latitude),
            longitude: parseFloat(gateWall.longitude),
            altitude: parseFloat(gateWall.altitude || 0),
            flowDirection: gateWall.flowDirection || this.flowDirections.NONE,
            batteryLevel: gateWall.batteryLevel || 85,
            pressure: gateWall.pressure || 0,
            isActive: gateWall.isActive !== undefined ? gateWall.isActive : false,
            connectedPipelines: gateWall.connectedPipelines || [],
            history: gateWall.history || [],
            createdAt: gateWall.createdAt || new Date().toISOString()
        };
        
        this.gateWalls.push(gwObj);
        
        const icon = this.icons[gwObj.type] || this.icons.straight;
        const marker = L.marker([gwObj.latitude, gwObj.longitude], { icon })
            .bindPopup(this.createPopup(gwObj))
            .addTo(window.map);
        
        marker.on('click', () => this.showDetails(gwObj.id));
        this.markers[gwObj.id] = marker;
        
        if (save) {
            Core.saveToStorage();
            Core.showNotification(`✅ Gate Wall "${gwObj.name}" added!`, 'success');
            HierarchySearch.buildHierarchy();
        }
        
        return true;
    },
    
    createPopup(gw) {
        const flowStatus = gw.isActive ? '🟢 Active' : '🔴 Inactive';
        const batteryIcon = gw.batteryLevel > 50 ? '🔋' : gw.batteryLevel > 20 ? '⚠️' : '🪫';
        
        return `
            <div style="min-width: 240px;">
                <strong style="font-size: 14px;">${gw.name}</strong><br>
                <small style="color: #666;">ID: ${gw.id}</small><br>
                <small style="color: #666;">Type: ${gw.type.toUpperCase()}</small><br>
                <small style="color: #666;">Flow: ${gw.flowDirection}</small><br>
                <small style="color: #666;">Status: ${flowStatus}</small><br>
                <small style="color: #666;">Battery: ${batteryIcon} ${gw.batteryLevel}%</small><br>
                <small style="color: #666;">Pressure: ${gw.pressure} PSI</small><br>
                <div style="margin-top: 10px; display: flex; gap: 6px;">
                    <button onclick="GateWallManager.showDetails('${gw.id}')" 
                        style="flex: 1; padding: 8px; background: #9C27B0; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 600;">
                        Control
                    </button>
                </div>
            </div>
        `;
    },
    
    showDetails(gateWallId) {
        const gw = this.gateWalls.find(g => g.id === gateWallId);
        if (!gw) return;
        
        const panel = document.getElementById('detailsPanel');
        const header = document.getElementById('panelHeader');
        const title = document.getElementById('panelTitle');
        const content = document.getElementById('panelContent');
        const tabs = document.getElementById('panelTabs');
        
        header.classList.remove('pipeline');
        header.classList.add('gatewall');
        title.textContent = `🚧 ${gw.name}`;
        tabs.style.display = 'flex';
        
        const flowControls = this.getFlowControlsHTML(gw);
        
        content.innerHTML = `
            <div class="panel-section" id="tab-static">
                <div class="section-header">
                    <h3>🚧 Gate Wall Information</h3>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Gate Wall ID:</span>
                    <span class="detail-value">${gw.id}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Type:</span>
                    <span class="detail-value">${gw.type.toUpperCase()}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Status:</span>
                    <span class="status-badge ${gw.isActive ? 'status-active' : 'status-inactive'}">
                        ${gw.isActive ? '🟢 Active' : '🔴 Inactive'}
                    </span>
                </div>
            </div>
            
            <div class="panel-section">
                <div class="section-header">
                    <h3>🎮 Flow Direction Control</h3>
                </div>
                <div class="flow-controls" id="flowControls">
                    ${flowControls}
                </div>
            </div>
            
            <div class="panel-section" id="tab-live">
                <div class="section-header">
                    <h3>📊 Live Monitoring</h3>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Battery Level:</span>
                    <span class="detail-value">${gw.batteryLevel}%</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Pressure:</span>
                    <span class="detail-value">${gw.pressure} PSI</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Flow Direction:</span>
                    <span class="detail-value">${gw.flowDirection}</span>
                </div>
            </div>
            
            <div class="panel-section" id="tab-history">
                <button class="btn btn-primary" onclick="showHistoryModal('${gw.id}', 'gatewall')">📈 View History</button>
            </div>
        `;
        
        panel.classList.add('active');
        window.map.setView([gw.latitude, gw.longitude], 16);
        if (this.markers[gw.id]) {
            this.markers[gw.id].openPopup();
        }
    },
    
    getFlowControlsHTML(gw) {
        const FD = this.flowDirections;
        
        if (gw.type === 'straight') {
            return `
                <button class="flow-btn ${gw.flowDirection === FD.STRAIGHT ? 'active' : ''}" 
                    onclick="GateWallManager.setFlowDirection('${gw.id}', '${FD.STRAIGHT}')">
                    ➡️ Flow
                </button>
                <button class="flow-btn ${gw.flowDirection === FD.NONE ? 'active' : ''}" 
                    onclick="GateWallManager.setFlowDirection('${gw.id}', '${FD.NONE}')">
                    ⛔ Stop
                </button>
            `;
        } else if (gw.type === 't-junction') {
            return `
                <button class="flow-btn ${gw.flowDirection === FD.LEFT ? 'active' : ''}" 
                    onclick="GateWallManager.setFlowDirection('${gw.id}', '${FD.LEFT}')">
                    ⬅️ Left
                </button>
                <button class="flow-btn ${gw.flowDirection === FD.RIGHT ? 'active' : ''}" 
                    onclick="GateWallManager.setFlowDirection('${gw.id}', '${FD.RIGHT}')">
                    ➡️ Right
                </button>
                <button class="flow-btn ${gw.flowDirection === FD.STRAIGHT ? 'active' : ''}" 
                    onclick="GateWallManager.setFlowDirection('${gw.id}', '${FD.STRAIGHT}')">
                    ⬆️ Straight
                </button>
                <button class="flow-btn ${gw.flowDirection === FD.NONE ? 'active' : ''}" 
                    onclick="GateWallManager.setFlowDirection('${gw.id}', '${FD.NONE}')">
                    ⛔ Stop
                </button>
            `;
        } else {
            return `
                <button class="flow-btn ${gw.flowDirection === FD.LEFT ? 'active' : ''}" 
                    onclick="GateWallManager.setFlowDirection('${gw.id}', '${FD.LEFT}')">
                    ⬅️ Left
                </button>
                <button class="flow-btn ${gw.flowDirection === FD.RIGHT ? 'active' : ''}" 
                    onclick="GateWallManager.setFlowDirection('${gw.id}', '${FD.RIGHT}')">
                    ➡️ Right
                </button>
                <button class="flow-btn ${gw.flowDirection === FD.STRAIGHT ? 'active' : ''}" 
                    onclick="GateWallManager.setFlowDirection('${gw.id}', '${FD.STRAIGHT}')">
                    ⬆️ Up
                </button>
                <button class="flow-btn ${gw.flowDirection === FD.ALL ? 'active' : ''}" 
                    onclick="GateWallManager.setFlowDirection('${gw.id}', '${FD.ALL}')">
                    🔀 All
                </button>
                <button class="flow-btn ${gw.flowDirection === FD.NONE ? 'active' : ''}" 
                    onclick="GateWallManager.setFlowDirection('${gw.id}', '${FD.NONE}')">
                    ⛔ Stop
                </button>
            `;
        }
    },
    
    setFlowDirection(gateWallId, direction) {
        const gw = this.gateWalls.find(g => g.id === gateWallId);
        if (!gw) return;
        
        gw.flowDirection = direction;
        gw.isActive = direction !== this.flowDirections.NONE;
        gw.pressure = gw.isActive ? (Math.random() * 30 + 15).toFixed(1) : 0;
        
        gw.history.push({
            timestamp: new Date().toISOString(),
            flowDirection: direction,
            pressure: gw.pressure,
            battery: gw.batteryLevel,
            isActive: gw.isActive
        });
        
        if (gw.history.length > 500) gw.history.shift();
        
        PipelineManager.updateWaterFlow();
        
        if (this.markers[gw.id]) {
            this.markers[gw.id].setPopupContent(this.createPopup(gw));
        }
        
        Core.saveToStorage();
        Core.showNotification(`✅ Flow set to: ${direction}`, 'success');
        this.showDetails(gateWallId);
    },
    
    startSimulation() {
        setInterval(() => {
            this.gateWalls.forEach(gw => {
                if (gw.isActive) {
                    gw.batteryLevel = Math.max(0, gw.batteryLevel - 0.05);
                    
                    if (gw.flowDirection !== this.flowDirections.NONE) {
                        gw.pressure = Math.max(0, Math.min(50, parseFloat(gw.pressure) + (Math.random() - 0.5) * 3));
                    }
                    
                    if (gw.batteryLevel <= 0) {
                        this.setFlowDirection(gw.id, this.flowDirections.NONE);
                        Core.showNotification(`⚠️ ${gw.name}: Battery depleted!`, 'warning');
                    }
                }
            });
            
            Core.saveToStorage();
        }, 5000);
    },
    
    deleteGateWall(gateWallId) {
        if (!confirm('🗑️ Delete this gate wall and its connections?')) return;
        
        const idx = this.gateWalls.findIndex(gw => gw.id === gateWallId);
        if (idx > -1) {
            if (this.markers[gateWallId]) {
                window.map.removeLayer(this.markers[gateWallId]);
                delete this.markers[gateWallId];
            }
            
            PipelineManager.removeGateWallConnections(gateWallId);
            const name = this.gateWalls[idx].name;
            this.gateWalls.splice(idx, 1);
            Core.saveToStorage();
            Core.showNotification(`✅ Gate wall "${name}" deleted`, 'info');
            HierarchySearch.buildHierarchy();
            closeDetailsPanel();
        }
    },
    
    getAllGateWalls() {
        return this.gateWalls;
    },
    
    clearAll() {
        Object.values(this.markers).forEach(m => window.map.removeLayer(m));
        this.gateWalls = [];
        this.markers = {};
    }
};

// ========== PIPELINE MANAGER ==========
const PipelineManager = {
    pipelines: [],
    polylines: {},
    drawingMode: false,
    currentPipeline: null,
    tempLine: null,
    lastClickTime: 0,
    lastClickPosition: null,
    doubleTapDelay: 300,
    
    init() {
        const saved = Core.loadFromStorage();
        if (saved && saved.pipelines) {
            saved.pipelines.forEach(p => this.addPipeline(p, false));
        }
        console.log(`✅ Loaded ${this.pipelines.length} pipelines`);
    },
    
    addPipelinePoint(latlng) {
        if (!this.currentPipeline) {
            this.currentPipeline = {
                id: 'pipeline_' + Date.now(),
                name: `Pipeline ${this.pipelines.length + 1}`,
                points: [],
                segments: [],
                connectedDevices: [],
                connectedGateWalls: [],
                flowActive: false,
                color: '#FF0000'
            };
        }
        
        this.currentPipeline.points.push([latlng.lat, latlng.lng]);
        this.checkNearbyConnections(latlng);
        this.updateTempLine();
    },
    
    checkNearbyConnections(latlng) {
        const threshold = 0.0005;
        
        DeviceManager.getAllDevices().forEach(device => {
            const distance = Math.sqrt(
                Math.pow(device.latitude - latlng.lat, 2) + 
                Math.pow(device.longitude - latlng.lng, 2)
            );
            
            if (distance < threshold && !this.currentPipeline.connectedDevices.includes(device.id)) {
                this.currentPipeline.connectedDevices.push(device.id);
                Core.showNotification(`✅ Connected to ${device.name}`, 'success');
            }
        });
        
        GateWallManager.getAllGateWalls().forEach(gw => {
            const distance = Math.sqrt(
                Math.pow(gw.latitude - latlng.lat, 2) + 
                Math.pow(gw.longitude - latlng.lng, 2)
            );
            
            if (distance < threshold && !this.currentPipeline.connectedGateWalls.includes(gw.id)) {
                this.currentPipeline.connectedGateWalls.push(gw.id);
                
                if (!gw.connectedPipelines.includes(this.currentPipeline.id)) {
                    gw.connectedPipelines.push(this.currentPipeline.id);
                }
                
                Core.showNotification(`✅ Connected to ${gw.name}`, 'success');
            }
        });
    },
    
    updateTempLine() {
        if (this.tempLine) {
            window.map.removeLayer(this.tempLine);
        }
        
        if (this.currentPipeline.points.length > 0) {
            this.tempLine = L.polyline(this.currentPipeline.points, {
                color: this.currentPipeline.color,
                weight: 4,
                opacity: 0.7,
                dashArray: '10, 10'
            }).addTo(window.map);
        }
    },
    
    finishCurrentSegment(latlng) {
        if (this.currentPipeline && this.currentPipeline.points.length > 1) {
            this.currentPipeline.segments.push([...this.currentPipeline.points]);
            this.currentPipeline.points = [[latlng.lat, latlng.lng]];
            this.updateTempLine();
            Core.showNotification('✅ New segment started', 'info');
        }
    },
    
    startDrawing() {
        this.drawingMode = true;
        this.currentPipeline = null;
        window.map.dragging.disable();
        window.map.getContainer().style.cursor = 'crosshair';
        
        document.getElementById('drawingIndicator').classList.add('active');
        document.getElementById('drawPipelineBtn').textContent = '✅ Finish Pipeline';
        document.getElementById('drawPipelineBtn').classList.remove('btn-success');
        document.getElementById('drawPipelineBtn').classList.add('btn-danger');
        
        Core.showNotification('🎨 Drawing mode active - Click to add points', 'info');
    },
    
    finishDrawing() {
        if (this.currentPipeline && this.currentPipeline.points.length > 1) {
            this.currentPipeline.segments.push([...this.currentPipeline.points]);
            this.addPipeline(this.currentPipeline);
        } else if (this.currentPipeline) {
            Core.showNotification('⚠️ Need at least 2 points', 'warning');
        }
        
        if (this.tempLine) {
            window.map.removeLayer(this.tempLine);
            this.tempLine = null;
        }
        
        this.drawingMode = false;
        this.currentPipeline = null;
        window.map.dragging.enable();
        window.map.getContainer().style.cursor = '';
        
        document.getElementById('drawingIndicator').classList.remove('active');
        document.getElementById('drawPipelineBtn').textContent = '🎨 Start Drawing Pipeline';
        document.getElementById('drawPipelineBtn').classList.remove('btn-danger');
        document.getElementById('drawPipelineBtn').classList.add('btn-success');
    },
    
    addPipeline(pipeline, save = true) {
        if (!pipeline.id || !pipeline.segments || pipeline.segments.length === 0) {
            Core.showNotification('❌ Invalid pipeline data', 'error');
            return false;
        }
        
        if (this.pipelines.find(p => p.id === pipeline.id)) {
            Core.showNotification('⚠️ Pipeline ID already exists', 'warning');
            return false;
        }
        
        this.pipelines.push(pipeline);
        
        pipeline.polylines = [];
        pipeline.segments.forEach(segment => {
            const line = L.polyline(segment, {
                color: pipeline.color,
                weight: 4,
                opacity: 0.8
            })
            .bindPopup(this.createPopup(pipeline))
            .addTo(window.map);
            
            pipeline.polylines.push(line);
        });
        
        if (save) {
            Core.saveToStorage();
            Core.showNotification('✅ Pipeline created!', 'success');
        }
        
        this.updateWaterFlow();
        return true;
    },
    
    createPopup(pipeline) {
        const connectedDevices = pipeline.connectedDevices
            .map(id => DeviceManager.getAllDevices().find(d => d.id === id))
            .filter(d => d)
            .map(d => d.name)
            .join(', ');
        
        const connectedGWs = pipeline.connectedGateWalls
            .map(id => GateWallManager.getAllGateWalls().find(gw => gw.id === id))
            .filter(gw => gw)
            .map(gw => gw.name)
            .join(', ');
        
        return `
            <div style="min-width: 240px;">
                <strong style="font-size: 14px;">${pipeline.name}</strong><br>
                <small style="color: #666;">ID: ${pipeline.id}</small><br>
                <small style="color: #666;">Status: ${pipeline.flowActive ? '🟢 Active' : '🔴 Inactive'}</small><br>
                ${connectedDevices ? `<small style="color: #666;">Devices: ${connectedDevices}</small><br>` : ''}
                ${connectedGWs ? `<small style="color: #666;">Gate Walls: ${connectedGWs}</small>` : ''}
                <div style="margin-top: 10px;">
                    <button onclick="PipelineManager.deletePipeline('${pipeline.id}')" 
                        style="width: 100%; padding: 8px; background: #dc3545; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 600;">
                        Delete
                    </button>
                </div>
            </div>
        `;
    },
    
    updateWaterFlow() {
        this.pipelines.forEach(pipeline => {
            let hasActiveFlow = false;
            
            for (let gwId of pipeline.connectedGateWalls) {
                const gw = GateWallManager.getAllGateWalls().find(g => g.id === gwId);
                if (gw && gw.isActive && gw.flowDirection !== 'none') {
                    hasActiveFlow = true;
                    break;
                }
            }
            
            pipeline.flowActive = hasActiveFlow;
            pipeline.color = hasActiveFlow ? '#2196F3' : '#FF0000';
            
            if (pipeline.polylines) {
                pipeline.polylines.forEach(line => {
                    line.setStyle({ 
                        color: pipeline.color,
                        opacity: hasActiveFlow ? 1 : 0.5
                    });
                });
            }
        });
        
        Core.saveToStorage();
    },
    
    deletePipeline(pipelineId) {
        if (!confirm('🗑️ Delete this pipeline?')) return;
        
        const idx = this.pipelines.findIndex(p => p.id === pipelineId);
        if (idx > -1) {
            const pipeline = this.pipelines[idx];
            
            if (pipeline.polylines) {
                pipeline.polylines.forEach(line => window.map.removeLayer(line));
            }
            
            this.pipelines.splice(idx, 1);
            Core.saveToStorage();
            Core.showNotification('✅ Pipeline deleted', 'info');
        }
    },
    
    removeDeviceConnections(deviceId) {
        this.pipelines.forEach(pipeline => {
            const idx = pipeline.connectedDevices.indexOf(deviceId);
            if (idx > -1) {
                pipeline.connectedDevices.splice(idx, 1);
            }
        });
        this.updateWaterFlow();
    },
    
    removeGateWallConnections(gateWallId) {
        this.pipelines.forEach(pipeline => {
            const idx = pipeline.connectedGateWalls.indexOf(gateWallId);
            if (idx > -1) {
                pipeline.connectedGateWalls.splice(idx, 1);
            }
        });
        this.updateWaterFlow();
    },
    
    getAllPipelines() {
        return this.pipelines;
    },
    
    clearAll() {
        this.pipelines.forEach(p => {
            if (p.polylines) {
                p.polylines.forEach(line => window.map.removeLayer(line));
            }
        });
        this.pipelines = [];
        this.polylines = {};
    }
};

// ========== HIERARCHICAL SEARCH ==========
const HierarchySearch = {
    hierarchy: {},
    
    init() {
        this.buildHierarchy();
    },
    
    buildHierarchy() {
        this.hierarchy = {};
        
        DeviceManager.getAllDevices().forEach(device => {
            this.addToHierarchy(device, 'device');
        });
        
        GateWallManager.getAllGateWalls().forEach(gw => {
            this.addToHierarchy(gw, 'gatewall');
        });
        
        this.populateCountries();
    },
    
    addToHierarchy(item, type) {
        const country = item.country || 'India';
        const state = item.state || 'Unassigned';
        const district = item.district || 'Unassigned';
        const mandal = item.mandal || 'Unassigned';
        const habitation = item.habitation || 'Unassigned';
        
        if (!this.hierarchy[country]) this.hierarchy[country] = {};
        if (!this.hierarchy[country][state]) this.hierarchy[country][state] = {};
        if (!this.hierarchy[country][state][district]) this.hierarchy[country][state][district] = {};
        if (!this.hierarchy[country][state][district][mandal]) this.hierarchy[country][state][district][mandal] = {};
        if (!this.hierarchy[country][state][district][mandal][habitation]) this.hierarchy[country][state][district][mandal][habitation] = {
            devices: [],
            gateWalls: []
        };
        
        if (type === 'device') {
            this.hierarchy[country][state][district][mandal][habitation].devices.push(item);
        } else {
            this.hierarchy[country][state][district][mandal][habitation].gateWalls.push(item);
        }
    },
    
    populateCountries() {
        const select = document.getElementById('searchCountry');
        const countries = Object.keys(this.hierarchy);
        
        if (countries.length > 0) {
            select.innerHTML = '<option value="">Select Country</option>' + 
                countries.map(c => `<option value="${c}">${c}</option>`).join('');
        }
    }
};

// ========== UI FUNCTIONS ==========
function addDevice() {
    const device = {
        name: document.getElementById('deviceName').value.trim(),
        id: document.getElementById('deviceId').value.trim(),
        type: document.getElementById('deviceType').value,
        country: document.getElementById('deviceCountry').value,
        state: document.getElementById('deviceState').value.trim(),
        district: document.getElementById('deviceDistrict').value.trim(),
        mandal: document.getElementById('deviceMandal').value.trim(),
        habitation: document.getElementById('deviceHabitation').value.trim(),
        latitude: parseFloat(document.getElementById('deviceLat').value),
        longitude: parseFloat(document.getElementById('deviceLng').value),
        altitude: parseFloat(document.getElementById('deviceAlt').value) || 0,
        capacity: parseFloat(document.getElementById('deviceCapacity').value) || 1000,
        history: []
    };
    
    if (DeviceManager.addDevice(device)) {
        ['deviceName', 'deviceId', 'deviceState', 'deviceDistrict', 'deviceMandal', 'deviceHabitation', 'deviceLat', 'deviceLng', 'deviceAlt', 'deviceCapacity'].forEach(id => {
            document.getElementById(id).value = '';
        });
        updateDeviceList();
    }
}

function addGateWall() {
    const gateWall = {
        name: document.getElementById('gwName').value.trim(),
        type: document.getElementById('gwType').value,
        country: document.getElementById('gwCountry').value,
        state: document.getElementById('gwState').value.trim(),
        district: document.getElementById('gwDistrict').value.trim(),
        mandal: document.getElementById('gwMandal').value.trim(),
        habitation: document.getElementById('gwHabitation').value.trim(),
        latitude: parseFloat(document.getElementById('gwLat').value),
        longitude: parseFloat(document.getElementById('gwLng').value),
        altitude: parseFloat(document.getElementById('gwAlt').value) || 0,
        flowDirection: document.getElementById('gwFlowDir').value
    };
    
    if (GateWallManager.addGateWall(gateWall)) {
        ['gwName', 'gwState', 'gwDistrict', 'gwMandal', 'gwHabitation', 'gwLat', 'gwLng', 'gwAlt'].forEach(id => {
            document.getElementById(id).value = '';
        });
        updateGateWallList();
    }
}

function updateDeviceList() {
    const container = document.getElementById('deviceListContainer');
    const devices = DeviceManager.getAllDevices();
    
    if (devices.length === 0) {
        container.innerHTML = '<div class="list-empty">📭 No devices added yet</div>';
        return;
    }
    
    container.innerHTML = devices.map(d => `
        <div class="list-item" onclick="DeviceManager.showDetails('${d.id}')">
            <div class="list-item-header">
                <span>📱 ${d.name}</span>
                <button onclick="event.stopPropagation(); DeviceManager.deleteDevice('${d.id}')" style="background: #dc3545; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; font-size: 11px;">Delete</button>
            </div>
            <div class="list-item-subtext">ID: ${d.id} • ${d.type.toUpperCase()} • ${d.habitation || d.mandal || 'N/A'}</div>
        </div>
    `).join('');
}

function updateGateWallList() {
    const container = document.getElementById('gateWallListContainer');
    const gateWalls = GateWallManager.getAllGateWalls();
    
    if (gateWalls.length === 0) {
        container.innerHTML = '<div class="list-empty">📭 No gate walls added yet</div>';
        return;
    }
    
    container.innerHTML = gateWalls.map(gw => `
        <div class="list-item" onclick="GateWallManager.showDetails('${gw.id}')">
            <div class="list-item-header">
                <span>🚧 ${gw.name}</span>
                <button onclick="event.stopPropagation(); GateWallManager.deleteGateWall('${gw.id}')" style="background: #dc3545; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; font-size: 11px;">Delete</button>
            </div>
            <div class="list-item-subtext">ID: ${gw.id} • ${gw.type.toUpperCase()} • ${gw.habitation || gw.mandal || 'N/A'}</div>
        </div>
    `).join('');
}

function toggleDrawPipeline() {
    if (PipelineManager.drawingMode) {
        PipelineManager.finishDrawing();
    } else {
        PipelineManager.startDrawing();
    }
}

function exportAllData() {
    Core.exportData();
}

function importData(event) {
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (e) => Core.importData(e.target.result);
        reader.readAsText(file);
    }
    event.target.value = '';
}

function clearAllData() {
    if (!confirm('⚠️ This will permanently delete ALL data. Are you sure?')) return;
    if (!confirm('🔴 FINAL WARNING: This cannot be undone!')) return;
    
    DeviceManager.clearAll();
    GateWallManager.clearAll();
    PipelineManager.clearAll();
    
    localStorage.removeItem(Core.STORAGE_KEY);
    Core.showNotification('🗑️ All data cleared', 'info');
    HierarchySearch.buildHierarchy();
}

// ========== MODAL FUNCTIONS ==========
function openModal(modalId) {
    document.getElementById(modalId).classList.add('active');
    if (modalId === 'deviceModal') updateDeviceList();
    if (modalId === 'gateWallModal') updateGateWallList();
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

function switchTab(category, tab) {
    const modal = document.getElementById(category === 'device' ? 'deviceModal' : 'gateWallModal');
    const prefix = category === 'device' ? 'device' : 'gatewall';
    
    modal.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    modal.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    
    event.target.classList.add('active');
    document.getElementById(`${prefix}-${tab}-tab`).classList.add('active');
}

function switchPanelTab(tab) {
    document.querySelectorAll('.panel-section').forEach(section => section.style.display = 'none');
    
    document.querySelectorAll('.panel-tab-btn').forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');
    
    const sections = document.querySelectorAll(`#tab-${tab}`);
    sections.forEach(s => s.style.display = 'block');
}

function closeDetailsPanel() {
    document.getElementById('detailsPanel').classList.remove('active');
}

function toggleSearchPanel() {
    document.getElementById('searchPanel').classList.toggle('active');
}

// ========== SEARCH FUNCTIONS ==========
function onCountryChange() {
    const country = document.getElementById('searchCountry').value;
    const stateSelect = document.getElementById('searchState');
    
    if (country && HierarchySearch.hierarchy[country]) {
        const states = Object.keys(HierarchySearch.hierarchy[country]);
        stateSelect.innerHTML = '<option value="">Select State</option>' + 
            states.map(s => `<option value="${s}">${s}</option>`).join('');
        stateSelect.disabled = false;
    } else {
        stateSelect.innerHTML = '<option value="">Select State</option>';
        stateSelect.disabled = true;
    }
    
    clearSearchSelects(['searchDistrict', 'searchMandal', 'searchHabitation']);
}

function onStateChange() {
    const country = document.getElementById('searchCountry').value;
    const state = document.getElementById('searchState').value;
    const districtSelect = document.getElementById('searchDistrict');
    
    if (country && state && HierarchySearch.hierarchy[country] && HierarchySearch.hierarchy[country][state]) {
        const districts = Object.keys(HierarchySearch.hierarchy[country][state]);
        districtSelect.innerHTML = '<option value="">Select District</option>' + 
            districts.map(d => `<option value="${d}">${d}</option>`).join('');
        districtSelect.disabled = false;
    } else {
        districtSelect.innerHTML = '<option value="">Select District</option>';
        districtSelect.disabled = true;
    }
    
    clearSearchSelects(['searchMandal', 'searchHabitation']);
}

function onDistrictChange() {
    const country = document.getElementById('searchCountry').value;
    const state = document.getElementById('searchState').value;
    const district = document.getElementById('searchDistrict').value;
    const mandalSelect = document.getElementById('searchMandal');
    
    if (country && state && district && HierarchySearch.hierarchy[country] && HierarchySearch.hierarchy[country][state] && HierarchySearch.hierarchy[country][state][district]) {
        const mandals = Object.keys(HierarchySearch.hierarchy[country][state][district]);
        mandalSelect.innerHTML = '<option value="">Select Mandal</option>' + 
            mandals.map(m => `<option value="${m}">${m}</option>`).join('');
        mandalSelect.disabled = false;
    } else {
        mandalSelect.innerHTML = '<option value="">Select Mandal</option>';
        mandalSelect.disabled = true;
    }
    
    clearSearchSelects(['searchHabitation']);
}

function onMandalChange() {
    const country = document.getElementById('searchCountry').value;
    const state = document.getElementById('searchState').value;
    const district = document.getElementById('searchDistrict').value;
    const mandal = document.getElementById('searchMandal').value;
    const habitationSelect = document.getElementById('searchHabitation');
    
    if (country && state && district && mandal && HierarchySearch.hierarchy[country] && HierarchySearch.hierarchy[country][state] && HierarchySearch.hierarchy[country][state][district] && HierarchySearch.hierarchy[country][state][district][mandal]) {
        const habitations = Object.keys(HierarchySearch.hierarchy[country][state][district][mandal]);
        habitationSelect.innerHTML = '<option value="">Select Habitation</option>' + 
            habitations.map(h => `<option value="${h}">${h}</option>`).join('');
        habitationSelect.disabled = false;
    } else {
        habitationSelect.innerHTML = '<option value="">Select Habitation</option>';
        habitationSelect.disabled = true;
    }
}

function onHabitationChange() {
    const country = document.getElementById('searchCountry').value;
    const state = document.getElementById('searchState').value;
    const district = document.getElementById('searchDistrict').value;
    const mandal = document.getElementById('searchMandal').value;
    const habitation = document.getElementById('searchHabitation').value;
    
    if (country && state && district && mandal && habitation && HierarchySearch.hierarchy[country] && HierarchySearch.hierarchy[country][state] && HierarchySearch.hierarchy[country][state][district] && HierarchySearch.hierarchy[country][state][district][mandal]) {
        const data = HierarchySearch.hierarchy[country][state][district][mandal][habitation];
        const results = [...data.devices, ...data.gateWalls];
        displaySearchResults(results);
    }
}

function onSearchQuery(query) {
    if (query.length < 1) {
        document.getElementById('searchResults').style.display = 'none';
        return;
    }
    
    const results = [];
    const q = query.toLowerCase();
    
    DeviceManager.getAllDevices().forEach(device => {
        if (device.name.toLowerCase().includes(q) || device.id.toLowerCase().includes(q)) {
            results.push({ ...device, type: 'device' });
        }
    });
    
    GateWallManager.getAllGateWalls().forEach(gw => {
        if (gw.name.toLowerCase().includes(q) || gw.id.toLowerCase().includes(q)) {
            results.push({ ...gw, type: 'gatewall' });
        }
    });
    
    PipelineManager.getAllPipelines().forEach(pipeline => {
        if (pipeline.name.toLowerCase().includes(q) || pipeline.id.toLowerCase().includes(q)) {
            results.push({ ...pipeline, type: 'pipeline' });
        }
    });
    
    displaySearchResults(results);
}

function displaySearchResults(items) {
    const container = document.getElementById('searchResults');
    const list = document.getElementById('searchResultsList');
    
    if (items.length === 0) {
        container.style.display = 'none';
        return;
    }
    
    list.innerHTML = items.map(item => {
        const type = item.type || (item.capacity ? 'device' : item.flowDirection ? 'gatewall' : 'pipeline');
        const typeClass = type === 'device' ? (item.type === 'ohsr' ? 'type-ohsr' : 'type-gateway') : 
                         type === 'gatewall' ? 'type-gatewall' : 'type-pipeline';
        const typeName = type === 'device' ? item.type.toUpperCase() : 
                        type === 'gatewall' ? 'GATE WALL' : 'PIPELINE';
        
        return `
            <div class="result-item" onclick="selectSearchItem('${item.id}', '${type}')">
                <span class="item-type ${typeClass}">${typeName}</span>
                <b>${item.name}</b><br>
                <small>${item.habitation || item.mandal || item.district || 'N/A'}</small>
            </div>
        `;
    }).join('');
    
    container.style.display = 'block';
}

function selectSearchItem(id, type) {
    if (type === 'device') {
        DeviceManager.showDetails(id);
    } else if (type === 'gatewall') {
        GateWallManager.showDetails(id);
    }
    toggleSearchPanel();
}

function clearSearchSelects(ids) {
    ids.forEach(id => {
        const select = document.getElementById(id);
        select.innerHTML = '<option value="">Select...</option>';
        select.disabled = true;
    });
}

// ========== HISTORY FUNCTIONS ==========
function showHistoryModal(deviceId, type = 'device') {
    const modal = document.getElementById('historyModal');
    const titleEl = document.getElementById('historyTitle');
    const tableBody = document.getElementById('historyTable').querySelector('tbody');
    
    let data = [];
    let name = '';
    
    if (type === 'device') {
        const device = DeviceManager.getAllDevices().find(d => d.id === deviceId);
        if (device) {
            name = device.name;
            data = device.history || [];
        }
    } else {
        const gw = GateWallManager.getAllGateWalls().find(g => g.id === deviceId);
        if (gw) {
            name = gw.name;
            data = gw.history || [];
        }
    }
    
    titleEl.textContent = `📊 History - ${name}`;
    
    if (data.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" style="text-align: center; padding: 20px; color: #999;">No historical data yet</td></tr>';
    } else {
        tableBody.innerHTML = data.map(record => `
            <tr>
                <td>${new Date(record.timestamp).toLocaleString()}</td>
                <td>${record.waterLevel || record.flowDirection || 'N/A'}</td>
                <td>${record.pressure || 'N/A'}</td>
                <td>${record.flowRate || 'N/A'}</td>
                <td>${record.phLevel || 'N/A'}</td>
                <td>${record.temperature || 'N/A'}</td>
                <td>${record.status || record.isActive ? 'Active' : 'Inactive'}</td>
            </tr>
        `).join('');
    }
    
    document.getElementById('historyCount').textContent = `${data.length} records`;
    document.getElementById('searchQuery').dataset.deviceId = deviceId;
    document.getElementById('searchQuery').dataset.type = type;
    
    modal.classList.add('active');
}

function closeHistoryModal() {
    document.getElementById('historyModal').classList.remove('active');
}

function exportHistoryToCSV() {
    const deviceId = document.getElementById('searchQuery').dataset.deviceId;
    const type = document.getElementById('searchQuery').dataset.type || 'device';
    
    let data = [];
    let name = '';
    
    if (type === 'device') {
        const device = DeviceManager.getAllDevices().find(d => d.id === deviceId);
        if (device) {
            name = device.name;
            data = device.history || [];
        }
    } else {
        const gw = GateWallManager.getAllGateWalls().find(g => g.id === deviceId);
        if (gw) {
            name = gw.name;
            data = gw.history || [];
        }
    }
    
    if (data.length === 0) {
        Core.showNotification('No data to export', 'warning');
        return;
    }
    
    let csv = 'Timestamp,Water Level,Pressure,Flow Rate,pH Level,Temperature,Status\n';
    data.forEach(record => {
        csv += `"${new Date(record.timestamp).toLocaleString()}",${record.waterLevel || ''}, ${record.pressure || ''},${record.flowRate || ''},${record.phLevel || ''},${record.temperature || ''},${record.status || ''}\n`;
    });
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}-history-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    
    Core.showNotification('✅ History exported to CSV', 'success');
}

function applyHistoryFilter() {
    Core.showNotification('📅 Filter applied', 'info');
}

function resetHistoryFilter() {
    document.getElementById('historyFromDate').value = '';
    document.getElementById('historyToDate').value = '';
    Core.showNotification('🔄 Filter reset', 'info');
}

function sortHistoryTable(column) {
    Core.showNotification(`📊 Sorted by ${column}`, 'info');
}

// ========== MAP FUNCTIONS ==========
function changeMapLayer(type) {
    if (window.currentLayer) {
        window.map.removeLayer(window.currentLayer);
    }
    
    const layers = {
        satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'),
        street: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'),
        terrain: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png'),
        dark: L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png')
    };
    
    window.currentLayer = layers[type];
    window.currentLayer.addTo(window.map);
    
    document.querySelectorAll('.map-controls button').forEach(btn => btn.classList.remove('active'));
    document.getElementById('btn-' + type).classList.add('active');
}

// ========== DEMO DATA GENERATOR ==========
function loadDemoData() {
    // Sample Devices
    const devices = [
        {
            id: 'OHSR001',
            name: 'Main OHSR Tank - Hanamkonda',
            type: 'ohsr',
            country: 'India',
            state: 'Telangana',
            district: 'Warangal',
            mandal: 'Warangal Urban',
            habitation: 'Hanamkonda',
            latitude: 17.385,
            longitude: 78.486,
            altitude: 150,
            capacity: 5000,
            history: generateMockHistory()
        },
        {
            id: 'OHSR002',
            name: 'Secondary Tank - Kazipet',
            type: 'ohsr',
            country: 'India',
            state: 'Telangana',
            district: 'Warangal',
            mandal: 'Warangal Urban',
            habitation: 'Kazipet',
            latitude: 17.395,
            longitude: 78.496,
            altitude: 140,
            capacity: 3000,
            history: generateMockHistory()
        },
        {
            id: 'GW001',
            name: 'Gateway Station 1',
            type: 'gateway',
            country: 'India',
            state: 'Telangana',
            district: 'Warangal',
            mandal: 'Warangal Urban',
            habitation: 'Hanamkonda',
            latitude: 17.380,
            longitude: 78.480,
            altitude: 145,
            capacity: 1000,
            history: generateMockHistory()
        }
    ];
    
    const gateWalls = [
        {
            id: 'GW_001',
            name: 'Main Flow Control Gate',
            type: 'straight',
            country: 'India',
            state: 'Telangana',
            district: 'Warangal',
            mandal: 'Warangal Urban',
            habitation: 'Hanamkonda',
            latitude: 17.390,
            longitude: 78.490,
            altitude: 148,
            flowDirection: 'none',
            batteryLevel: 85,
            pressure: 0,
            isActive: false,
            history: []
        },
        {
            id: 'GW_002',
            name: 'T-Junction Splitter',
            type: 't-junction',
            country: 'India',
            state: 'Telangana',
            district: 'Warangal',
            mandal: 'Warangal Urban',
            habitation: 'Kazipet',
            latitude: 17.400,
            longitude: 78.500,
            altitude: 140,
            flowDirection: 'none',
            batteryLevel: 92,
            pressure: 0,
            isActive: false,
            history: []
        }
    ];
    
    // Add devices
    devices.forEach(d => DeviceManager.addDevice(d, false));
    
    // Add gate walls
    gateWalls.forEach(gw => GateWallManager.addGateWall(gw, false));
    
    Core.saveToStorage();
    HierarchySearch.buildHierarchy();
    Core.showNotification('✅ Demo data loaded! (3 devices + 2 gate walls)', 'success');
}

function generateMockHistory() {
    const history = [];
    const now = new Date();
    
    for (let i = 20; i >= 0; i--) {
        const timestamp = new Date(now.getTime() - i * 5 * 60000);
        history.push({
            timestamp: timestamp.toISOString(),
            waterLevel: (Math.random() * 8 + 1).toFixed(2),
            pressure: (Math.random() * 35 + 10).toFixed(1),
            flowRate: (Math.random() * 120 + 20).toFixed(1),
            phLevel: (6.5 + Math.random() * 1).toFixed(2),
            temperature: (22 + Math.random() * 8).toFixed(1),
            status: Math.random() > 0.1 ? 'active' : 'fault'
        });
    }
    
    return history;
}

// ========== INITIALIZATION ==========
window.onload = () => {
    console.log('🚀 Starting IoT Water Management System...');
    
    // Initialize map
    window.map = L.map('map').setView([17.385, 78.486], 13);
    changeMapLayer('satellite');
    
    // Disable right-click context menu
    window.map.on('contextmenu', (e) => {
        const lat = e.latlng.lat.toFixed(6);
        const lng = e.latlng.lng.toFixed(6);
        
        if (document.getElementById('deviceModal').classList.contains('active')) {
            document.getElementById('deviceLat').value = lat;
            document.getElementById('deviceLng').value = lng;
        }
        
        if (document.getElementById('gateWallModal').classList.contains('active')) {
            document.getElementById('gwLat').value = lat;
            document.getElementById('gwLng').value = lng;
        }
    });
    
    // Setup drawing mode on map
    window.map.on('click', (e) => {
        if (PipelineManager.drawingMode) {
            const currentTime = Date.now();
            const timeDiff = currentTime - PipelineManager.lastClickTime;
            const isSameLocation = PipelineManager.lastClickPosition && 
                Math.abs(e.latlng.lat - PipelineManager.lastClickPosition.lat) < 0.0001 &&
                Math.abs(e.latlng.lng - PipelineManager.lastClickPosition.lng) < 0.0001;
            
            if (timeDiff < PipelineManager.doubleTapDelay && isSameLocation) {
                PipelineManager.finishCurrentSegment(e.latlng);
            } else {
                PipelineManager.addPipelinePoint(e.latlng);
            }
            
            PipelineManager.lastClickTime = currentTime;
            PipelineManager.lastClickPosition = e.latlng;
        }
    });
    
    // Initialize systems
    Core.init();
    DeviceManager.init();
    GateWallManager.init();
    PipelineManager.init();
    HierarchySearch.init();
    
    // Button listeners
    document.getElementById('deviceSettingsBtn').onclick = () => openModal('deviceModal');
    document.getElementById('gateWallSettingsBtn').onclick = () => openModal('gateWallModal');
    document.getElementById('searchBtn').onclick = toggleSearchPanel;
    
    // Close modals on outside click
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                closeModal(modal.id);
            }
        });
    });
    
    // Load demo data
    loadDemoData();
    
    console.log('✅ Application ready!');
};
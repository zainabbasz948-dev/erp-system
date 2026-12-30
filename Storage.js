// ===== storage.js =====
// This file saves and reads all data of the system (localStorage).
// If a backend is added later, only this file needs to change.

// Names (keys) under which data is saved
const KEYS = {
  employees: "efs_employees",
  training: "efs_training",
  requirements: "efs_requirements",
  notices: "efs_notices",
  settings: "efs_settings"
};

// Default settings (can be changed from the Settings page)
const DEFAULT_SETTINGS = {
  trainingMonths: 3,       // training duration in months
  safetyGapMonths: 1,      // extra buffer in months
  yellowDays: 90,          // yellow alert if days left <= 90
  redDays: 30,             // red alert if days left <= 30
  departments: ["Web", "Social Media", "Apps"]
};

// ----- Basic functions -----

// Read a list or object from localStorage
function getData(key) {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error("Error reading data:", error);
    return [];
  }
}

// Save a list or object to localStorage
function saveData(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error("Error saving data:", error);
    return false;
  }
}

// Create a unique ID for a new record
function generateId() {
  return Date.now().toString() + Math.floor(Math.random() * 1000);
}

// ----- Functions for lists (employees, training, etc.) -----

// Add a new record
function addItem(key, item) {
  const list = getData(key);
  item.id = generateId();
  list.push(item);
  saveData(key, list);
  return item;
}

// Update a record (found by id)
function updateItem(key, id, newData) {
  const list = getData(key);
  const index = list.findIndex(function (item) {
    return item.id === id;
  });
  if (index === -1) return false;
  list[index] = Object.assign({}, list[index], newData);
  saveData(key, list);
  return true;
}

// Delete a record (found by id)
function deleteItem(key, id) {
  const list = getData(key).filter(function (item) {
    return item.id !== id;
  });
  saveData(key, list);
}

// Find one record by id
function getItemById(key, id) {
  return getData(key).find(function (item) {
    return item.id === id;
  });
}

// ----- Settings functions -----

function getSettings() {
  try {
    const saved = localStorage.getItem(KEYS.settings);
    if (!saved) return Object.assign({}, DEFAULT_SETTINGS);
    return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(saved));
  } catch (error) {
    return Object.assign({}, DEFAULT_SETTINGS);
  }
}

function saveSettings(settings) {
  return saveData(KEYS.settings, settings);
}

// Department list (used in dropdowns)
function getDepartments() {
  return getSettings().departments;
}
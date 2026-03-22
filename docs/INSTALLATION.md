# Installation

## Prerequisites
- Node.js 18+ and npm
- Google Chrome browser

## Setup

1. **Install dashboard dependencies**:
   ```bash
   cd dashboard
   npm install
   ```

2. **Build the dashboard** (compiles React app into the extension):
   ```bash
   npm run build
   ```
   This outputs the built dashboard to `extension/dashboard/`.

3. **Load the extension in Chrome**:
   - Open `chrome://extensions/`
   - Enable "Developer mode" (top right)
   - Click "Load unpacked"
   - Select the `extension/` folder

4. **Start tracking**: Visit any supported platform (Zomato, Swiggy, Blinkit, Zepto) and the extension will automatically detect your orders.

5. **View Dashboard**: Click the extension icon and then "View Dashboard".

## No Backend Needed
All data is stored locally in your browser using IndexedDB. No server, no database, no accounts required.

## Development

To run the dashboard in dev mode (for making UI changes):
```bash
npm run dev:dashboard
```
Note: The dashboard in dev mode won't have access to extension data. Build and reload the extension to test with real data.

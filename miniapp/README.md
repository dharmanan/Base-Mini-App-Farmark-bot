# Farcaster Kaydet Bot - Miniapp

React Native (Expo) library and management app for Farcaster.

## 📱 Screens

### 1. Library (📚 Library)
- View all saved casts
- Full-text search
- Sort by save date
- Pull-to-refresh

### 2. Tags (🏷️ Tags)
- View all tags
- Filter by tag
- List casts by tag

### 3. Pro Features (✨ Pro)
- Pro NFT minting
- Library Summary (AI)
- Author Notifications (bulk DM)

## 🚀 Setup

```bash
cd miniapp
npm install
npm start
```

### iOS
```bash
npm run ios
```

### Android
```bash
npm run android
```

### Web
```bash
npm run web
```

## 🔑 Environment Variables

Create `.env` file:
```
REACT_APP_API_URL=https://your-backend-url.vercel.app
```

## 📦 Dependencies

- React Native 0.73.0
- Expo 50.0.0
- @react-navigation/native
- @react-navigation/bottom-tabs
- axios
- @react-native-async-storage/async-storage

## 🏗️ Architecture

```
miniapp/
├── App.js (Tab Navigation)
├── app.json (Expo config)
├── package.json
├── src/
│   ├── api.js (Backend API calls)
│   └── screens/
│       ├── LibraryScreen.js (📚 Library)
│       ├── TagsScreen.js (🏷️ Tags)
│       └── ProScreen.js (✨ Pro)
└── babel.config.js
```

## 🔌 API Endpoints

- `GET /api/get-bookmarks` - Bookmarks list
- `GET /api/get-bookmarks?query=...` - Search
- `GET /api/get-bookmarks?tag=...` - Tag filter
- `POST /api/pro-command` - Pro command

## 📄 License

MIT

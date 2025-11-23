import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Text, View, StyleSheet, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LibraryScreen from './src/screens/LibraryScreen';
import TagsScreen from './src/screens/TagsScreen';
import ProScreen from './src/screens/ProScreen';
import AdminScreen from './src/screens/AdminScreen';

// Import Farcaster Miniapp SDK
let sdk = null;
try {
  import('@farcaster/miniapp-sdk').then(module => {
    sdk = module.default;
    // console.log('✅ Farcaster Miniapp SDK loaded');
  }).catch(e => {
    console.warn('⚠️ Farcaster Miniapp SDK not available:', e.message);
  });
} catch (e) {
  console.warn('⚠️ Farcaster Miniapp SDK import error:', e.message);
}

const Tab = createBottomTabNavigator();

function TabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopColor: '#e0e0e0',
        },
        tabBarActiveTintColor: '#007AFF',
        tabBarInactiveTintColor: '#999',
      }}
    >
      <Tab.Screen
        name="Library"
        component={LibraryScreen}
        options={{
          tabBarLabel: 'Library',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>📚</Text>,
        }}
      />
      <Tab.Screen
        name="Tags"
        component={TagsScreen}
        options={{
          tabBarLabel: 'Tags',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>🏷️</Text>,
        }}
      />
      <Tab.Screen
        name="Pro"
        component={ProScreen}
        options={{
          tabBarLabel: 'Pro',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>✨</Text>,
        }}
      />
      <Tab.Screen
        name="Admin"
        component={AdminScreen}
        options={{
          tabBarLabel: 'Admin',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>⚙️</Text>,
        }}
      />
    </Tab.Navigator>
  );
}
  
export default function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [hasFid, setHasFid] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    initializeFid();
    
    // Listen for messages from Farcaster frame with user FID
    const handleMessage = (event) => {
      try {
        if (event.data && event.data.fid) {
          const fid = String(event.data.fid);
          AsyncStorage.setItem('userFid', fid);
          // console.log('✅ FID from Farcaster frame:', fid);
          setHasFid(true);
        }
      } catch (err) {
        console.error('Error handling frame message:', err);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const initializeFid = async () => {
    try {
      // Check if FID already saved
      const savedFid = await AsyncStorage.getItem('userFid');
      if (savedFid) {
        // console.log('✅ FID from AsyncStorage:', savedFid);
        setHasFid(true);
        setIsLoading(false);
        return;
      }

      // Try Farcaster Frame SDK first
      if (sdk && typeof sdk.context !== 'undefined') {
        try {
          // console.log('📡 Fetching context from Farcaster Frame SDK...');
          const context = await Promise.race([
            sdk.context,
            new Promise((_, reject) =>
              setTimeout(() => reject(new Error('Context timeout')), 3000)
            )
          ]);

          if (context && context.user && context.user.fid) {
            const fid = String(context.user.fid);
            // console.log('✅ FID from Farcaster SDK:', fid);
            await AsyncStorage.setItem('userFid', fid);
            setHasFid(true);
            setIsLoading(false);
            return;
          }
        } catch (sdkError) {
          console.warn('⚠️ SDK context not available:', sdkError.message);
        }
      }

      // Fallback: Request FID from Farcaster frame via postMessage
      if (window.parent && window.parent.postMessage) {
        window.parent.postMessage({ type: 'GET_FID' }, '*');
        // console.log('📢 Requested FID from Farcaster frame via postMessage');
        
        // Wait for frame response
        setTimeout(() => {
          setIsLoading(false);
        }, 2000);
      } else {
        setIsLoading(false);
        setError('Not running in Farcaster frame');
      }
    } catch (err) {
      console.error('Error initializing FID:', err);
      setIsLoading(false);
      setError('Error initializing: ' + err.message);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaProvider>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.loadingText}>Loading Farcaster...</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if (error || !hasFid) {
    return (
      <SafeAreaProvider>
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>❌ {error || 'FID not available'}</Text>
          <Text style={styles.errorSubtext}>Please open in Farcaster miniapp</Text>
        </View>
      </SafeAreaProvider>
    );
  }
    
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <TabNavigator />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  errorText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#e74c3c',
  },
  errorSubtext: {
    fontSize: 14,
    color: '#666',
  },
});

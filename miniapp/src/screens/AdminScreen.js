import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput
} from 'react-native';
import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'https://your-backend-url.vercel.app';

export default function AdminScreen() {
  const [adminKey, setAdminKey] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleLogin = async () => {
    if (!adminKey.trim()) {
      Alert.alert('Error', 'Please enter admin key');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.get(`${API_BASE_URL}/api/analytics`, {
        params: { key: adminKey }
      });
      setAnalytics(response.data);
      setIsAuthenticated(true);
      Alert.alert('Success', 'Authenticated as admin');
    } catch (error) {
      Alert.alert('Error', error.response?.data?.error || 'Authentication failed');
      setAdminKey('');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const response = await axios.get(`${API_BASE_URL}/api/analytics`, {
        params: { key: adminKey }
      });
      setAnalytics(response.data);
    } catch (error) {
      Alert.alert('Error', 'Failed to refresh analytics');
    } finally {
      setRefreshing(false);
    }
  };

  const renderLoginScreen = () => (
    <SafeAreaView style={styles.container}>
      <View style={styles.loginContainer}>
        <Text style={styles.title}>🔐 Admin Dashboard</Text>
        <Text style={styles.subtitle}>Enter admin key to view analytics</Text>
        
        <TextInput
          style={styles.input}
          placeholder="Admin Key"
          secureTextEntry
          value={adminKey}
          onChangeText={setAdminKey}
        />
        
        <TouchableOpacity
          style={[styles.button, styles.loginButton]}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Login</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );

  const renderAnalytics = () => (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshing={refreshing}
        onRefresh={handleRefresh}
      >
        <View style={styles.header}>
          <Text style={styles.title}>📊 Analytics Dashboard</Text>
          <TouchableOpacity
            style={styles.logoutButton}
            onPress={() => {
              setIsAuthenticated(false);
              setAdminKey('');
              setAnalytics(null);
            }}
          >
            <Text style={styles.logoutButtonText}>Logout</Text>
          </TouchableOpacity>
        </View>

        {/* Bookmarks Stats */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>📚 Bookmarks</Text>
          <View style={styles.statRow}>
            <Text style={styles.statLabel}>Total Bookmarks:</Text>
            <Text style={styles.statValue}>{analytics?.bookmarks?.total_bookmarks || 0}</Text>
          </View>
          <View style={styles.statRow}>
            <Text style={styles.statLabel}>Total Users:</Text>
            <Text style={styles.statValue}>{analytics?.bookmarks?.total_users || 0}</Text>
          </View>
        </View>

        {/* Pro Usage Stats with Rate Limit Progress */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>✨ Pro Features (Last 24h)</Text>
          <View style={styles.statRow}>
            <Text style={styles.statLabel}>Summaries Generated:</Text>
            <Text style={styles.statValue}>{analytics?.pro_usage?.total_summaries || 0}</Text>
          </View>
          <View style={styles.statRow}>
            <Text style={styles.statLabel}>Pro Users Active:</Text>
            <Text style={styles.statValue}>{analytics?.pro_usage?.pro_users || 0}</Text>
          </View>
          
          {/* Rate Limit Progress Bar */}
          <View style={styles.statRow}>
            <Text style={styles.statLabel}>Gemini Limit Usage:</Text>
            <Text style={styles.statValue}>
              {analytics?.pro_usage?.total_summaries || 0}/{analytics?.limits?.gemini_free_daily || 60}
            </Text>
          </View>
          
          <View style={styles.progressBarContainer}>
            <View 
              style={[
                styles.progressBar,
                {
                  width: `${Math.min(100, ((analytics?.pro_usage?.total_summaries || 0) / (analytics?.limits?.gemini_free_daily || 60)) * 100)}%`,
                  backgroundColor: (analytics?.pro_usage?.total_summaries || 0) > 48 ? '#FF6B6B' : '#4CAF50'
                }
              ]}
            />
          </View>
          
          <Text style={styles.remainingText}>
            {Math.max(0, (analytics?.limits?.gemini_free_daily || 60) - (analytics?.pro_usage?.total_summaries || 0))} remaining
          </Text>
        </View>

        {/* Queue Status */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>📤 Notification Queue</Text>
          <View style={styles.statRow}>
            <Text style={styles.statLabel}>Pending:</Text>
            <Text style={[styles.statValue, { color: '#FF6B6B' }]}>
              {analytics?.queue?.pending || 0}
            </Text>
          </View>
          <View style={styles.statRow}>
            <Text style={styles.statLabel}>Sent:</Text>
            <Text style={[styles.statValue, { color: '#4CAF50' }]}>
              {analytics?.queue?.sent || 0}
            </Text>
          </View>
        </View>

        {/* Daily Active Users */}
        {analytics?.daily_active && analytics.daily_active.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>📈 Daily Active Users (Last 7 Days)</Text>
            {analytics.daily_active.map((day, idx) => (
              <View key={idx} style={styles.statRow}>
                <Text style={styles.statLabel}>{day.day}:</Text>
                <Text style={styles.statValue}>
                  {day.active_users} users, {day.bookmarks_count} bookmarks
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Rate Limit Warning */}
        {analytics?.pro_usage?.total_summaries > 48 && (
          <View style={[styles.card, styles.warningCard]}>
            <Text style={styles.warningTitle}>⚠️  Rate Limit Warning</Text>
            <Text style={styles.warningText}>
              {60 - (analytics?.pro_usage?.total_summaries || 0)} requests remaining today
            </Text>
            <Text style={styles.warningText}>
              Gemini free tier: 60 requests per day
            </Text>
          </View>
        )}

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Last updated: {new Date(analytics?.timestamp).toLocaleString()}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );

  return isAuthenticated ? renderAnalytics() : renderLoginScreen();
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  loginContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#000',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 24,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  button: {
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  loginButton: {
    backgroundColor: '#007AFF',
  },
  logoutButton: {
    backgroundColor: '#FF3B30',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  logoutButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000',
    marginBottom: 12,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
  },
  statValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000',
  },
  progressBarContainer: {
    height: 12,
    backgroundColor: '#e0e0e0',
    borderRadius: 6,
    marginVertical: 12,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    borderRadius: 6,
  },
  remainingText: {
    fontSize: 12,
    color: '#999',
    fontWeight: '500',
  },
  warningCard: {
    borderLeftColor: '#FFD700',
    backgroundColor: '#FFFBEA',
  },
  warningTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FF9500',
    marginBottom: 8,
  },
  warningText: {
    fontSize: 14,
    color: '#FF9500',
    marginVertical: 4,
  },
  footer: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    color: '#999',
  }
});

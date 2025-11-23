import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Alert
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { runProCommand } from '../api';

export default function ProScreen() {
  const [userFid, setUserFid] = useState(null);
  const [isPro, setIsPro] = useState(false);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(null);
  const [retryCountdown, setRetryCountdown] = useState(0);

  React.useEffect(() => {
    initializePro();
  }, []);

  // Retry countdown timer
  React.useEffect(() => {
    if (retryCountdown > 0) {
      const timer = setTimeout(() => setRetryCountdown(retryCountdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [retryCountdown]);

  const initializePro = async () => {
    const fid = await AsyncStorage.getItem('userFid');
    setUserFid(fid);
    // Pro durumunu kontrol et (backend'den alınacak)
    // setIsPro(true/false);
  };

  const handleGenerateSummary = async () => {
    if (!userFid) {
      Alert.alert('Error', 'User FID not found');
      return;
    }

    if (!isPro) {
      Alert.alert('Pro Required', 'You can access the summary feature by minting the @farmark Pro NFT');
      return;
    }

    if (retryCountdown > 0) {
      Alert.alert('Rate Limited', `Please wait ${retryCountdown} seconds before retrying`);
      return;
    }

    setLoading(true);
    try {
      const result = await runProCommand(userFid, null, 'summarize');
      setSummary(result.summary);
      Alert.alert('Success', '✅ Summary created and published!');
    } catch (error) {
      // Check if it's a rate limit error
      if (error.response?.status === 503 || error.response?.status === 504) {
        const retryAfter = error.response?.data?.retryAfter || 300;
        setRetryCountdown(Math.ceil(retryAfter / 60)); // Convert to minutes
        Alert.alert(
          'Service Busy', 
          `AI service is temporarily unavailable. Please try again in ${Math.ceil(retryAfter / 60)} minutes.`
        );
      } else if (error.response?.status === 429) {
        setRetryCountdown(5); // 5 minutes
        Alert.alert(
          'Rate Limit', 
          'Too many requests. Please try again in 5 minutes.'
        );
      } else {
        Alert.alert('Error', 'Summary generation failed: ' + error.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.title}>✨ Pro Özellikler</Text>
        </View>

        <View style={styles.proStatusCard}>
          <Text style={styles.statusTitle}>Account Status</Text>
          <View style={[styles.statusBadge, isPro && styles.statusBadgeActive]}>
            <Text style={[styles.statusText, isPro && styles.statusTextActive]}>
              {isPro ? '✓ Pro Member' : 'Standard Member'}
            </Text>
          </View>
        </View>

        <View style={styles.featuresContainer}>
          <Text style={styles.featuresTitle}>Pro Features</Text>

          <View style={styles.featureCard}>
            <Text style={styles.featureName}>📚 Library Summary</Text>
            <Text style={styles.featureDescription}>
              Summarize all your saved casts with AI. Turn 10+ casts into one summary.
            </Text>
            <Text style={styles.featurePrice}>💰 Cost: ~$0.013/özet</Text>
            
            <TouchableOpacity
              style={[styles.featureButton, isPro ? styles.featureButtonActive : styles.featureButtonDisabled, retryCountdown > 0 && styles.featureButtonDisabled]}
              onPress={handleGenerateSummary}
              disabled={!isPro || loading || retryCountdown > 0}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.featureButtonText}>
                  {retryCountdown > 0 
                    ? `Retry in ${retryCountdown}m` 
                    : (isPro ? 'Generate Summary' : 'Pro Required')
                  }
                </Text>
              )}
            </TouchableOpacity>
          </View>

          {summary && (
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>📄 Özet</Text>
              <Text style={styles.summaryText}>{summary}</Text>
            </View>
          )}

          <View style={styles.featureCard}>
            <Text style={styles.featureName}>🔔 Author Notifications (Coming Soon)</Text>
            <Text style={styles.featureDescription}>
              Authors get notified in bulk.
            </Text>
            <Text style={styles.featurePrice}>💰 Cost: ~$0.01/yazar</Text>
          </View>
        </View>

        <View style={styles.mintCard}>
          <Text style={styles.mintTitle}>🎟️ Mint Pro NFT</Text>
          <Text style={styles.mintDescription}>
            Mint the @farmark Pro NFT to unlock all features.
          </Text>
          <TouchableOpacity
            style={styles.mintButton}
            onPress={() => Alert.alert('Coming Soon', 'Pro NFT mint özelliği yakında geliyor')}
          >
            <Text style={styles.mintButtonText}>Mint NFT (1 $ - Coming Soon)</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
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
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#000',
  },
  proStatusCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#FFD700',
  },
  statusTitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  statusBadge: {
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignSelf: 'flex-start',
  },
  statusBadgeActive: {
    backgroundColor: '#E8F5E9',
  },
  statusText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
  },
  statusTextActive: {
    color: '#4CAF50',
  },
  featuresContainer: {
    marginBottom: 16,
  },
  featuresTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000',
    marginBottom: 12,
  },
  featureCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
  },
  featureName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000',
    marginBottom: 8,
  },
  featureDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
    marginBottom: 8,
  },
  featurePrice: {
    fontSize: 12,
    color: '#FFB300',
    fontWeight: '600',
    marginBottom: 12,
  },
  featureButton: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  featureButtonActive: {
    backgroundColor: '#007AFF',
  },
  featureButtonDisabled: {
    backgroundColor: '#CCC',
  },
  featureButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  summaryCard: {
    backgroundColor: '#E3F2FD',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#2196F3',
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1976D2',
    marginBottom: 8,
  },
  summaryText: {
    fontSize: 13,
    color: '#333',
    lineHeight: 18,
  },
  mintCard: {
    backgroundColor: '#fff8dc',
    borderRadius: 8,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#FFD700',
  },
  mintTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000',
    marginBottom: 8,
  },
  mintDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
    marginBottom: 12,
  },
  mintButton: {
    backgroundColor: '#FFD700',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  mintButtonText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '700',
  },
});

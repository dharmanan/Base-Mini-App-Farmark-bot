import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  RefreshControl
} from 'react-native';
import { getAllTags, getBookmarksByTag } from '../api';

export default function TagsScreen() {
  const [tags, setTags] = useState([]);
  const [selectedTag, setSelectedTag] = useState(null);
  const [bookmarksForTag, setBookmarksForTag] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  React.useEffect(() => {
    loadTags();
  }, []);

  const loadTags = async () => {
    setLoading(true);
    try {
      const userFid = await AsyncStorage.getItem('userFid');
      if (userFid) {
        const allTags = await getAllTags(userFid);
        setTags(allTags);
      }
    } catch (error) {
      console.error('Error loading tags:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleTagPress = async (tag) => {
    setSelectedTag(tag);
    try {
      const userFid = await AsyncStorage.getItem('userFid');
      if (userFid) {
        const bookmarks = await getBookmarksByTag(userFid, tag);
        setBookmarksForTag(bookmarks);
      }
    } catch (error) {
      console.error('Tag filter error:', error);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadTags().then(() => setRefreshing(false));
  }, []);

  const renderTag = ({ item }) => (
    <TouchableOpacity
      style={[styles.tagButton, selectedTag === item && styles.tagButtonActive]}
      onPress={() => handleTagPress(item)}
    >
      <Text style={[styles.tagButtonText, selectedTag === item && styles.tagButtonTextActive]}>
        {item}
      </Text>
    </TouchableOpacity>
  );

  const renderBookmarkForTag = ({ item }) => (
    <View style={styles.bookmarkCard}>
      <Text style={styles.castText}>{item.cast_text}</Text>
      <Text style={styles.timestamp}>
        {new Date(item.saved_at).toLocaleDateString('tr-TR')}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>🏷️ Tags</Text>
      </View>

      <View style={styles.tagsListContainer}>
        <FlatList
          data={tags}
          renderItem={renderTag}
          keyExtractor={(item) => item}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tagsListContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        />
      </View>

      {selectedTag && (
        <View style={styles.selectedContainer}>
          <Text style={styles.selectedText}>
            {selectedTag} ({bookmarksForTag.length} casts)
          </Text>
        </View>
      )}

      <FlatList
        data={bookmarksForTag}
        renderItem={renderBookmarkForTag}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>
              {selectedTag ? 'No casts for this tag' : 'Select a tag'}
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#000',
  },
  tagsListContainer: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  tagsListContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  tagButton: {
    backgroundColor: '#f0f0f0',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  tagButtonActive: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  tagButtonText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
  },
  tagButtonTextActive: {
    color: '#fff',
  },
  selectedContainer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  selectedText: {
    fontSize: 14,
    color: '#007AFF',
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 300,
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
  },
  bookmarkCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#FF6B6B',
  },
  castText: {
    fontSize: 14,
    color: '#000',
    lineHeight: 20,
    marginBottom: 8,
  },
  timestamp: {
    fontSize: 12,
    color: '#999',
  },
});

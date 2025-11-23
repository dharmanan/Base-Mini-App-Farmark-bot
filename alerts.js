/**
 * Alert System for Rate Limits and Monitoring
 * Sends notifications when thresholds are exceeded
 */

const { sql } = require('@vercel/postgres');
const { sendDirectMessage, publishCast } = require('./neynar');

class AlertSystem {
  constructor() {
    this.alertThresholds = {
      rate_limit_80: 0.8,    // Alert at 80% usage
      rate_limit_95: 0.95,   // Critical at 95%
      rate_limit_100: 1.0    // Hard limit at 100%
    };
    
    this.lastAlertTime = new Map(); // Track last alert to avoid spam
    this.alertCooldown = 60 * 60 * 1000; // 1 hour cooldown between alerts
  }

  /**
   * Check rate limit and send alerts
   * @param {number} requestsUsed - Requests used today
   * @param {number} dailyLimit - Daily limit (default 60)
   * @returns {object} - Alert status
   */
  async checkRateLimit(requestsUsed, dailyLimit = 60) {
    const percentageUsed = requestsUsed / dailyLimit;
    const alertKey = 'rate_limit';
    const lastAlert = this.lastAlertTime.get(alertKey) || 0;
    const now = Date.now();

    let alert = null;

    if (percentageUsed >= this.alertThresholds.rate_limit_100) {
      alert = {
        level: 'CRITICAL',
        threshold: 100,
        message: `🚨 Rate limit EXCEEDED: ${requestsUsed}/${dailyLimit} requests used`,
        action: 'STOP_SERVING_PRO'
      };
    } else if (percentageUsed >= this.alertThresholds.rate_limit_95) {
      alert = {
        level: 'CRITICAL',
        threshold: 95,
        message: `⚠️ CRITICAL: Rate limit at 95%: ${requestsUsed}/${dailyLimit} requests`,
        action: 'WARN_USERS'
      };
    } else if (percentageUsed >= this.alertThresholds.rate_limit_80) {
      alert = {
        level: 'WARNING',
        threshold: 80,
        message: `⚠️ Rate limit approaching 80%: ${requestsUsed}/${dailyLimit} requests`,
        action: 'MONITOR_CLOSELY'
      };
    }

    // Send alert if threshold exceeded and cooldown elapsed
    if (alert && (now - lastAlert) > this.alertCooldown) {
      await this.sendAlert(alert);
      this.lastAlertTime.set(alertKey, now);
      return { ...alert, sent: true };
    }

    return alert || { level: 'OK', percentageUsed };
  }

  /**
   * Send alert via multiple channels
   * @param {object} alert - Alert object
   */
  async sendAlert(alert) {
    try {
      console.log(`[ALERT] ${alert.level}: ${alert.message}`);

      // Log alert to database
      await sql`
        INSERT INTO alerts (level, message, action, created_at)
        VALUES (${alert.level}, ${alert.message}, ${alert.action}, NOW())
      `;

      // Notify admins if critical
      if (alert.level === 'CRITICAL') {
        const adminNotif = `${alert.message}\n\nAction: ${alert.action}\nTime: ${new Date().toISOString()}`;
        
        // This would be sent to admin user (if implemented)
        console.log('[ADMIN_NOTIFICATION]', adminNotif);
      }
    } catch (error) {
      console.error('Error sending alert:', error);
    }
  }

  /**
   * Get alert history
   * @param {number} hours - Hours to look back
   * @returns {array} - Alert history
   */
  async getAlertHistory(hours = 24) {
    try {
      const alerts = await sql`
        SELECT * FROM alerts
        WHERE created_at > NOW() - INTERVAL '${hours} hours'
        ORDER BY created_at DESC
      `;
      return alerts.rows || [];
    } catch (error) {
      console.error('Error fetching alert history:', error);
      return [];
    }
  }

  /**
   * Create alert database table
   */
  async initializeAlertTable() {
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS alerts (
          id SERIAL PRIMARY KEY,
          level TEXT NOT NULL,
          message TEXT NOT NULL,
          action TEXT,
          created_at TIMESTAMPTZ DEFAULT now()
        );
      `;
      console.log('✅ Alert table initialized');
    } catch (error) {
      console.error('Error initializing alert table:', error);
    }
  }

  /**
   * Check Pro user quota
   * @param {number} userFid - User FID
   * @param {number} monthlyQuota - Monthly quota
   * @returns {object} - Usage status
   */
  async checkUserQuota(userFid, monthlyQuota = 30) {
    try {
      const usage = await sql`
        SELECT COUNT(*) as count
        FROM pro_commands
        WHERE user_fid = ${userFid}
        AND created_at > NOW() - INTERVAL '30 days'
        AND command = 'summarize'
      `;

      const used = usage.rows[0]?.count || 0;
      const remaining = Math.max(0, monthlyQuota - used);
      const percentageUsed = used / monthlyQuota;

      return {
        user_fid: userFid,
        used,
        quota: monthlyQuota,
        remaining,
        percentageUsed,
        exceeded: used >= monthlyQuota
      };
    } catch (error) {
      console.error('Error checking user quota:', error);
      return null;
    }
  }

  /**
   * Send daily summary email to admins
   * @param {object} stats - Stats object from analytics
   */
  async sendDailySummary(stats) {
    try {
      const summary = `
📊 Daily Summary Report
━━━━━━━━━━━━━━━━━━━━━
Date: ${new Date().toISOString().split('T')[0]}

📚 Bookmarks: ${stats.bookmarks?.total_bookmarks || 0}
Users: ${stats.bookmarks?.total_users || 0}

✨ Pro Usage (24h):
Summaries: ${stats.pro_usage?.total_summaries || 0}
Pro Users: ${stats.pro_usage?.pro_users || 0}

📤 Notifications:
Pending: ${stats.queue?.pending || 0}
Sent: ${stats.queue?.sent || 0}

💰 Costs:
Est. Daily Cost: $${(stats.pro_usage?.total_summaries || 0) * 0.000025}
Est. Monthly Cost: $${(stats.pro_usage?.total_summaries || 0) * 30 * 0.000025}
      `;

      console.log(summary);

      // Log to database
      await sql`
        INSERT INTO alerts (level, message, action)
        VALUES ('INFO', ${summary}, 'DAILY_SUMMARY')
      `;
    } catch (error) {
      console.error('Error sending daily summary:', error);
    }
  }
}

// Create singleton instance
const alertSystem = new AlertSystem();

module.exports = alertSystem;

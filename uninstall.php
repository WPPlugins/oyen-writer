<?php
/**
 * Runs when the plugin is deleted from wp-admin. Removes our options, scheduled events and
 * transients. It never deletes posts, images or categories: the member's content stays.
 *
 * @package Abai
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

/**
 * Remove this plugin's data from the current site.
 *
 * @return void
 */
function abai_uninstall_site() {
	delete_option( 'abai_credentials' );
	delete_option( 'abai_state' );
	delete_option( 'abai_monetize' );
	delete_option( 'abai_authors' );
	// Settings and scheduled events left by versions before 0.5.0 (first-run choice, backup job state). Only our own
	// option names; any files those versions wrote are not touched.
	foreach ( array( 'abai_first_run', 'abai_care_job', 'abai_care_lock', 'abai_care_queue', 'abai_care_last', 'abai_care_seen', 'abai_care_pull_lock', 'abai_care_last_pull', 'abai_care_lastman', 'abai_care_reported' ) as $abai_option ) {
		delete_option( $abai_option );
	}

	wp_clear_scheduled_hook( 'abai_pull_deliveries' );
	wp_clear_scheduled_hook( 'abai_daily_sync' );
	wp_clear_scheduled_hook( 'abai_care_step' ); // Scheduled by versions before 0.5.0.

	delete_transient( 'abai_pull_lock' ); // Older versions kept the pull lock in a transient.
	delete_option( 'abai_pull_lock' );

	// Replay-protection markers are transients named abai_n_<md5>; per-article delivery locks are abai_lock_<md5>.
	global $wpdb;
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- one-off cleanup of our own prefixed transients and locks on uninstall.
	$wpdb->query(
		$wpdb->prepare(
			"DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s OR option_name LIKE %s",
			$wpdb->esc_like( '_transient_abai_' ) . '%',
			$wpdb->esc_like( '_transient_timeout_abai_' ) . '%',
			$wpdb->esc_like( 'abai_lock_' ) . '%'
		)
	);
}

if ( is_multisite() ) {
	foreach ( get_sites(
		array(
			'number' => 0,
			'fields' => 'ids',
		)
	) as $abai_site_id ) {
		switch_to_blog( $abai_site_id );
		abai_uninstall_site();
		restore_current_blog();
	}
} else {
	abai_uninstall_site();
}

<?php
/**
 * Background jobs: sync existing posts to the service, and pull deliveries it could not push.
 *
 * @package Abai
 */

namespace Abai;

use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Posts-index sync and the pull-fallback delivery.
 */
final class Sync {

	const PULL_HOOK  = 'abai_pull_deliveries';
	const DAILY_HOOK = 'abai_daily_sync';
	const LOCK       = 'abai_pull_lock';
	const LOCK_TTL   = 600;
	const THROTTLE   = 60;

	/**
	 * Register the 15-minute cron interval.
	 *
	 * @param array $schedules Existing schedules.
	 * @return array
	 */
	public static function cron_schedules( $schedules ) {
		$schedules['abai_fifteen_minutes'] = array(
			'interval' => 900,
			'display'  => __( 'Every 15 minutes', 'oyen-writer' ),
		);
		return $schedules;
	}

	/**
	 * Make sure the recurring jobs are scheduled. They do nothing until the site is connected.
	 *
	 * @return void
	 */
	public static function schedule() {
		if ( ! wp_next_scheduled( self::PULL_HOOK ) ) {
			wp_schedule_event( time() + 300, 'abai_fifteen_minutes', self::PULL_HOOK );
		}
		if ( ! wp_next_scheduled( self::DAILY_HOOK ) ) {
			wp_schedule_event( time() + 3600, 'daily', self::DAILY_HOOK );
		}
	}

	/**
	 * Remove the recurring jobs.
	 *
	 * @return void
	 */
	public static function unschedule() {
		wp_clear_scheduled_hook( self::PULL_HOOK );
		wp_clear_scheduled_hook( self::DAILY_HOOK );
	}

	/**
	 * Send the site's published posts (title, URL, excerpt) so articles can link to real pages and
	 * avoid repeating existing topics.
	 *
	 * @return int|WP_Error Number of posts synced.
	 */
	public static function posts() {
		if ( ! Options::is_connected() ) {
			return 0;
		}
		$synced = 0;
		for ( $page = 1; $page <= 20; $page++ ) { // At most 2,000 posts, 100 at a time; the newest ones matter most.
			$posts = get_posts(
				array(
					'post_type'      => 'post',
					'post_status'    => 'publish',
					'has_password'   => false,
					'posts_per_page' => 100,
					'paged'          => $page,
					'orderby'        => 'date',
					'order'          => 'DESC',
					'no_found_rows'  => true,
				)
			);
			if ( empty( $posts ) ) {
				break;
			}
			$batch = array();
			foreach ( $posts as $post ) {
				$title = trim( wp_strip_all_tags( html_entity_decode( get_the_title( $post ), ENT_QUOTES, 'UTF-8' ) ) );
				if ( '' === $title ) {
					continue;
				}
				$batch[] = array(
					'wp_post_id' => (int) $post->ID,
					'title'      => mb_substr( $title, 0, 500 ),
					'url'        => get_permalink( $post ),
					'excerpt'    => mb_substr( wp_trim_words( wp_strip_all_tags( $post->post_excerpt ? $post->post_excerpt : $post->post_content ), 30, '' ), 0, 1000 ),
				);
			}
			if ( $batch ) {
				$res = Api_Client::request( 'POST', '/v1/site/posts-index', array( 'posts' => $batch ) );
				if ( is_wp_error( $res ) ) {
					return $res;
				}
				$synced += count( $batch );
			}
			if ( count( $posts ) < 100 ) {
				break;
			}
		}
		Options::set_state( 'last_posts_sync', time() );
		return $synced;
	}

	/**
	 * Daily cron entry point.
	 *
	 * @return void
	 */
	public static function cron_posts() {
		self::posts();
	}

	/**
	 * Fetch articles the service could not push (firewalls, security plugins, maintenance mode),
	 * create the posts, and acknowledge them.
	 *
	 * @param bool $force Ignore the 60-second throttle (used by the "check now" button). The lock still applies.
	 * @return array {delivered:int, error?:string}
	 */
	public static function pull( $force = false ) {
		if ( ! Options::is_connected() ) {
			return array( 'delivered' => 0 );
		}
		// Opportunistic pulls (dashboard loads, cron) run at most once a minute; the button skips this.
		if ( ! $force && (int) Options::state( 'last_pull', 0 ) > time() - self::THROTTLE ) {
			return array( 'delivered' => 0 );
		}
		// Only one pull at a time, forced or not (add_option is atomic).
		if ( ! Delivery::acquire_lock( self::LOCK, self::LOCK_TTL ) ) {
			return array( 'delivered' => 0 );
		}
		try {
			return self::pull_locked();
		} finally {
			delete_option( self::LOCK );
		}
	}

	/**
	 * Fetch, deliver and acknowledge pending articles. Runs while holding the pull lock.
	 *
	 * @return array {delivered:int, error?:string}
	 */
	private static function pull_locked() {
		$res = Api_Client::request( 'GET', '/v1/site/deliveries/pending' );
		Options::set_state( 'next_pull_at', 0 );
		self::note_next_pull( is_wp_error( $res ) ? array() : $res );
		if ( is_wp_error( $res ) ) {
			Options::set_state( 'last_pull_error', $res->get_error_code() );
			return array(
				'delivered' => 0,
				'error'     => $res->get_error_code(),
			);
		}

		$count = 0;
		foreach ( isset( $res['deliveries'] ) && is_array( $res['deliveries'] ) ? $res['deliveries'] : array() as $payload ) {
			if ( ! is_array( $payload ) ) {
				continue;
			}
			$made = Delivery::handle( $payload );
			if ( is_wp_error( $made ) ) {
				continue;
			}
			$ack = Api_Client::request(
				'POST',
				'/v1/site/deliveries/' . rawurlencode( (string) $payload['article_id'] ) . '/ack',
				array(
					'wp_post_id' => $made['wp_post_id'],
					'url'        => $made['url'],
				)
			);
			if ( ! is_wp_error( $ack ) ) {
				++$count;
			}
		}
		Options::set_state( 'last_pull', time() );
		Options::set_state( 'last_pull_error', '' );
		return array( 'delivered' => $count );
	}

	/**
	 * Cron entry point for the pull fallback.
	 *
	 * @return void
	 */
	public static function cron_pull() {
		if ( self::tick_due() ) {
			self::pull( false );
		}
	}

	/**
	 * Whether this 15-minute cron run should contact the service. The service says how soon it wants to hear from the
	 * site (next_pull_s): an hour when nothing is waiting and its pushes reach the site, 15 minutes otherwise. Decided
	 * once per run. Opening the plugin always pulls.
	 *
	 * @return bool
	 */
	public static function tick_due() {
		static $due = null;
		if ( null === $due ) {
			$due = (int) Options::state( 'next_pull_at', 0 ) <= time();
		}
		return $due;
	}

	/**
	 * Remember when the service wants the next fallback pull (900 to 3600 seconds from now).
	 *
	 * @param array $res Decoded response that may carry next_pull_s.
	 * @return void
	 */
	public static function note_next_pull( $res ) {
		$secs = is_array( $res ) && isset( $res['next_pull_s'] ) ? (int) $res['next_pull_s'] : 900;
		$secs = max( 900, min( 3600, $secs ) );
		// Minus a minute so a cron run that fires a little early still catches the window.
		$current = (int) Options::state( 'next_pull_at', 0 );
		$next    = time() + $secs - 60;
		// Keep the sooner of the current and the new hint.
		if ( $current <= time() || $next < $current ) {
			Options::set_state( 'next_pull_at', $next );
		}
	}
}

<?php
/**
 * Stored connection credentials and small bits of state.
 *
 * @package Abai
 */

namespace Abai;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Options access. Everything is stored with autoload disabled so it never loads on front-end requests.
 */
final class Options {

	const CREDENTIALS = 'abai_credentials';
	const STATE       = 'abai_state';

	/**
	 * Post authors the site owner chose in this plugin's own screens: {default:int, connected_by:int, allowed:int[]}.
	 * Delivery only uses an author from this list (see Delivery::author()), never one the service names on its own.
	 */
	const AUTHORS     = 'abai_authors';
	const MAX_AUTHORS = 50;

	/**
	 * The locally stored author choices.
	 *
	 * @return array{default:int,connected_by:int,allowed:int[]}
	 */
	public static function authors() {
		$raw     = get_option( self::AUTHORS, array() );
		$raw     = is_array( $raw ) ? $raw : array();
		$allowed = isset( $raw['allowed'] ) && is_array( $raw['allowed'] ) ? array_values( array_filter( array_map( 'absint', $raw['allowed'] ) ) ) : array();
		return array(
			'default'      => isset( $raw['default'] ) ? absint( $raw['default'] ) : 0,
			'connected_by' => isset( $raw['connected_by'] ) ? absint( $raw['connected_by'] ) : 0,
			'allowed'      => $allowed,
		);
	}

	/**
	 * Remember an author the owner picked in the plugin (settings or a campaign). Only users who can edit posts.
	 *
	 * @param int  $user_id    User id (0 or invalid: ignored).
	 * @param bool $as_default Also make it the site default author.
	 * @return void
	 */
	public static function remember_author( $user_id, $as_default = false ) {
		$user_id = absint( $user_id );
		if ( $user_id <= 0 || ! user_can( $user_id, 'edit_posts' ) ) {
			return;
		}
		$authors = self::authors();
		if ( ! in_array( $user_id, $authors['allowed'], true ) ) {
			$authors['allowed'][] = $user_id;
			$authors['allowed']   = array_slice( $authors['allowed'], -self::MAX_AUTHORS );
		}
		if ( $as_default ) {
			$authors['default'] = $user_id;
		}
		update_option( self::AUTHORS, $authors, false );
	}

	/**
	 * Remember which administrator connected the site (the fallback author).
	 *
	 * @param int $user_id User id.
	 * @return void
	 */
	public static function set_connected_by( $user_id ) {
		$authors                 = self::authors();
		$authors['connected_by'] = absint( $user_id );
		update_option( self::AUTHORS, $authors, false );
	}

	/**
	 * Connection credentials, or null when the site is not connected.
	 *
	 * @return array|null {site_id, site_key, site_secret}
	 */
	public static function credentials() {
		$creds = get_option( self::CREDENTIALS, array() );
		if ( is_array( $creds ) && ! empty( $creds['site_id'] ) && ! empty( $creds['site_key'] ) && ! empty( $creds['site_secret'] ) ) {
			return $creds;
		}
		return null;
	}

	/**
	 * Save the credentials returned (once) by the service.
	 *
	 * @param string $site_id     Site id.
	 * @param string $site_key    Public site key.
	 * @param string $site_secret Shared secret.
	 * @return void
	 */
	public static function save_credentials( $site_id, $site_key, $site_secret ) {
		update_option(
			self::CREDENTIALS,
			array(
				'site_id'     => (string) $site_id,
				'site_key'    => (string) $site_key,
				'site_secret' => (string) $site_secret,
			),
			false
		);
		delete_transient( 'abai_site_status' );
	}

	/**
	 * Forget the credentials and any state.
	 *
	 * @return void
	 */
	public static function clear() {
		delete_option( self::CREDENTIALS );
		delete_option( self::STATE );
		delete_transient( 'abai_site_status' );
	}

	/**
	 * Whether this site has been connected.
	 *
	 * @return bool
	 */
	public static function is_connected() {
		return null !== self::credentials();
	}

	/**
	 * Small state bag (last sync time, etc.).
	 *
	 * @param string $key      Key.
	 * @param mixed  $fallback Value when the key is not set.
	 * @return mixed
	 */
	public static function state( $key, $fallback = null ) {
		$state = get_option( self::STATE, array() );
		return is_array( $state ) && array_key_exists( $key, $state ) ? $state[ $key ] : $fallback;
	}

	/**
	 * Update one state value.
	 *
	 * @param string $key   Key.
	 * @param mixed  $value Value.
	 * @return void
	 */
	public static function set_state( $key, $value ) {
		$state = get_option( self::STATE, array() );
		if ( ! is_array( $state ) ) {
			$state = array();
		}
		$state[ $key ] = $value;
		update_option( self::STATE, $state, false );
	}

	/**
	 * Service base URL, without a trailing slash.
	 *
	 * @return string
	 */
	public static function api_url() {
		return untrailingslashit( (string) apply_filters( 'abai_api_url', ABAI_API_URL ) );
	}
}

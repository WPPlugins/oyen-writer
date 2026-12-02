<?php
/**
 * REST routes: the signed delivery endpoint (service -> site) and the admin API used by the
 * wp-admin screen (browser -> this site -> service). The browser never sees the site secret.
 *
 * @package Abai
 */

namespace Abai;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Route registration and handlers.
 */
final class Rest {

	// Legacy name kept for backward compatibility with earlier versions.
	const NS           = 'autowriter-ai/v1';
	const SIGNED_ROUTE = '/autowriter-ai/v1/deliver';
	const UUID_PATTERN = '[0-9a-fA-F-]{36}';

	/** The service's answer to GET /v1/site, cached so opening Oyen Writer pages does not call the service each time. */
	const STATUS_CACHE = 'abai_site_status';

	/**
	 * Forget the cached site status (after the owner changes anything, or a delivery).
	 *
	 * @return void
	 */
	public static function forget_status() {
		delete_transient( self::STATUS_CACHE );
	}

	/**
	 * Any admin request that changes something clears the status cache, so the next screen shows the change.
	 *
	 * @param mixed           $response Response.
	 * @param array           $handler  Route handler.
	 * @param WP_REST_Request $request  Request.
	 * @return mixed
	 */
	public static function after_admin_write( $response, $handler, $request ) {
		if ( $request instanceof WP_REST_Request && 'GET' !== $request->get_method() && 0 === strpos( (string) $request->get_route(), '/' . self::NS . '/' ) ) {
			self::forget_status();
		}
		return $response;
	}

	/**
	 * Register routes.
	 *
	 * @return void
	 */
	public static function register() {
		register_rest_route(
			self::NS,
			'/deliver',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'deliver' ),
				'permission_callback' => array( __CLASS__, 'authorize_service' ),
			)
		);

		$admin = array( __CLASS__, 'can_manage' );
		$map   = array(
			array( 'GET', '/admin/status', 'status' ),
			array( 'POST', '/admin/connect/start', 'connect_start' ),
			array( 'POST', '/admin/connect/verify', 'connect_verify' ),
			array( 'GET', '/admin/connect/methods', 'connect_methods' ),
			array( 'POST', '/admin/feedback', 'feedback' ),
			array( 'GET', '/admin/templates', 'templates' ),
			array( 'POST', '/admin/studio', 'studio' ),
			array( 'POST', '/admin/topic-ideas', 'topic_ideas' ),
			array( 'POST', '/admin/topics/bulk', 'topics_bulk' ),
			array( 'GET', '/admin/health', 'health' ),
			array( 'GET', '/admin/video', 'video' ),
			array( 'GET', '/admin/monetize', 'monetize_get' ),
			array( 'PUT', '/admin/monetize', 'monetize_save' ),
			array( 'POST', '/admin/connect/google/start', 'google_start' ),
			array( 'GET', '/admin/connect/google/poll', 'google_poll' ),
			array( 'PUT', '/admin/settings', 'save_settings' ),
			array( 'PUT', '/admin/autopilot', 'set_autopilot' ),
			array( 'POST', '/admin/free-article', 'free_article' ),
			array( 'GET', '/admin/articles', 'articles' ),
			array( 'GET', '/admin/topics', 'topics' ),
			array( 'POST', '/admin/topics', 'add_topic' ),
			array( 'PUT', '/admin/topics/order', 'order_topics' ),
			array( 'POST', '/admin/billing/checkout', 'checkout' ),
			array( 'POST', '/admin/billing/portal', 'portal' ),
			array( 'GET', '/admin/billing/state', 'billing_state' ),
			array( 'POST', '/admin/billing/change', 'billing_change' ),
			array( 'POST', '/admin/billing/cancel', 'billing_cancel' ),
			array( 'POST', '/admin/billing/resume', 'billing_resume' ),
			array( 'POST', '/admin/billing/preview', 'billing_preview' ),
			array( 'POST', '/admin/billing/pending/cancel', 'billing_pending_cancel' ),
			array( 'POST', '/admin/dashboard-link', 'dashboard_link' ),
			array( 'POST', '/admin/publish', 'publish' ),
			array( 'POST', '/admin/sync', 'sync' ),
			array( 'POST', '/admin/pull', 'pull' ),
			array( 'POST', '/admin/disconnect', 'disconnect' ),
			array( 'GET', '/admin/campaigns', 'campaigns' ),
			array( 'POST', '/admin/campaigns', 'campaign_create' ),
			array( 'GET', '/admin/queue', 'queue' ),
			array( 'GET', '/admin/categories', 'categories' ),
		);
		foreach ( $map as $row ) {
			register_rest_route(
				self::NS,
				$row[1],
				array(
					'methods'             => $row[0],
					'callback'            => array( __CLASS__, $row[2] ),
					'permission_callback' => $admin,
				)
			);
		}
		register_rest_route(
			self::NS,
			'/admin/articles/(?P<id>' . self::UUID_PATTERN . ')',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'article' ),
				'permission_callback' => $admin,
			)
		);
		// One campaign: read, save, delete; and its actions (status, duplicate, write one now).
		$campaign = '/admin/campaigns/(?P<id>[0-9a-fA-F-]{32,36})';
		foreach (
			array(
				array( 'GET', '', 'campaign_get' ),
				array( 'PUT', '', 'campaign_save' ),
				array( 'DELETE', '', 'campaign_delete' ),
				array( 'PUT', '/status', 'campaign_status' ),
				array( 'POST', '/duplicate', 'campaign_duplicate' ),
				array( 'POST', '/write', 'campaign_write' ),
			) as $row
		) {
			register_rest_route(
				self::NS,
				$campaign . $row[1],
				array(
					'methods'             => $row[0],
					'callback'            => array( __CLASS__, $row[2] ),
					'permission_callback' => $admin,
				)
			);
		}
		register_rest_route(
			self::NS,
			'/admin/topics/(?P<id>' . self::UUID_PATTERN . ')',
			array(
				'methods'             => 'DELETE',
				'callback'            => array( __CLASS__, 'delete_topic' ),
				'permission_callback' => $admin,
			)
		);
	}

	// ------------------------------------------------------------------ permissions

	/**
	 * Admin routes: administrators only. The REST nonce (X-WP-Nonce) is checked by core before this runs;
	 * without it the request is anonymous and fails here.
	 *
	 * @return bool
	 */
	public static function can_manage() {
		return current_user_can( 'manage_options' );
	}

	/**
	 * The service -> site delivery route. Authenticated by HMAC signature, timestamp window and replay cache.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public static function authorize_service( WP_REST_Request $request ) {
		$route  = self::SIGNED_ROUTE;
		$denied = new WP_Error( 'abai_unauthorized', __( 'Invalid credentials.', 'oyen-writer' ), array( 'status' => 401 ) );
		$creds  = Options::credentials();
		if ( null === $creds ) {
			return $denied;
		}
		$key       = (string) $request->get_header( 'x-site-key' );
		$timestamp = (string) $request->get_header( 'x-timestamp' );
		$nonce     = (string) $request->get_header( 'x-nonce' );
		$signature = (string) $request->get_header( 'x-signature' );
		if ( '' === $key || ! hash_equals( $creds['site_id'], $key ) ) {
			return $denied;
		}
		if ( ! Signer::verify( $creds['site_secret'], $timestamp, $nonce, $signature, 'POST', $route, $request->get_body() ) ) {
			return $denied;
		}
		// A signature is good for one use inside its window.
		$replay_key = 'abai_n_' . md5( strtolower( $signature ) );
		if ( false !== get_transient( $replay_key ) ) {
			return $denied;
		}
		set_transient( $replay_key, 1, 10 * MINUTE_IN_SECONDS );
		return true;
	}

	// ------------------------------------------------------------------ service -> site

	/**
	 * Receive a pushed article.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function deliver( WP_REST_Request $request ) {
		$payload = json_decode( $request->get_body(), true );
		if ( ! is_array( $payload ) ) {
			return new WP_Error( 'abai_bad_payload', __( 'Invalid request body.', 'oyen-writer' ), array( 'status' => 400 ) );
		}
		$result = Delivery::handle( $payload );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		return new WP_REST_Response(
			array(
				'wp_post_id' => $result['wp_post_id'],
				'url'        => $result['url'],
			),
			200
		);
	}

	// ------------------------------------------------------------------ admin helpers

	/**
	 * Recursively sanitize JSON input. The service validates strictly too; this protects WordPress.
	 *
	 * @param mixed  $value Value.
	 * @param string $key   Field name (long-text fields keep their line breaks).
	 * @return mixed
	 */
	private static function clean( $value, $key = '' ) {
		if ( is_array( $value ) ) {
			$out = array();
			foreach ( $value as $k => $v ) {
				$out[ $k ] = self::clean( $v, is_string( $k ) ? $k : $key );
			}
			return $out;
		}
		if ( is_string( $value ) ) {
			return in_array( $key, array( 'brand_voice', 'notes' ), true ) ? sanitize_textarea_field( $value ) : sanitize_text_field( $value );
		}
		return is_bool( $value ) || is_int( $value ) || is_float( $value ) || null === $value ? $value : null;
	}

	/**
	 * JSON body of an admin request, sanitized.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array
	 */
	private static function body( WP_REST_Request $request ) {
		$data = $request->get_json_params();
		return is_array( $data ) ? self::clean( $data ) : array();
	}

	/**
	 * Wrap a service result as a REST response.
	 *
	 * @param array|WP_Error $result Result.
	 * @return WP_REST_Response|WP_Error
	 */
	private static function respond( $result ) {
		return is_wp_error( $result ) ? $result : new WP_REST_Response( $result, 200 );
	}

	// ------------------------------------------------------------------ admin handlers

	/**
	 * Dashboard state: connection, plan, usage, autopilot, messages.
	 *
	 * @param WP_REST_Request|null $request Request (?fresh=1 skips the 5-minute cache).
	 * @return WP_REST_Response|WP_Error
	 */
	public static function status( $request = null ) {
		$base = array(
			'connected' => Options::is_connected(),
			'profile'   => Profile::summary(),
		);
		if ( ! $base['connected'] && is_array( get_transient( 'abai_google_connect' ) ) ) {
			// A Google sign-in is in progress. The tab Google sends back to WordPress often loads before the tab that
			// started it has polled (background tabs poll slowly), so whichever page loads first collects it.
			$poll = self::collect_google_connect();
			if ( 'ready' === $poll['status'] ) {
				$base['connected'] = true;
			} else {
				$base['google_pending'] = array(
					'status'      => $poll['status'],
					'waiting_for' => isset( $poll['waiting_for'] ) ? $poll['waiting_for'] : '',
				);
			}
		}
		if ( ! $base['connected'] ) {
			return new WP_REST_Response( $base, 200 );
		}
		$pulled = Sync::pull( false ); // Opportunistic (at most once a minute): deliver anything waiting while the owner is here.
		if ( $pulled['delivered'] > 0 ) {
			self::forget_status();
		}
		// Request budget (spec 8.3): the service's status is cached for 5 minutes and cleared after any change the owner
		// makes here. ?fresh=1 (Refresh, and the polls of a job the owner started) asks the service again.
		$fresh  = $request instanceof WP_REST_Request && ! empty( $request->get_param( 'fresh' ) );
		$remote = $fresh ? false : get_transient( self::STATUS_CACHE );
		$cached = is_array( $remote );
		if ( ! $cached ) {
			$remote = Api_Client::request( 'GET', '/v1/site' );
			if ( is_wp_error( $remote ) ) {
				return $remote;
			}
			set_transient( self::STATUS_CACHE, $remote, 5 * MINUTE_IN_SECONDS );
		}
		$local = array(
			'pulled' => $pulled['delivered'],
			'cached' => $cached,
		);
		return new WP_REST_Response( array_merge( $remote, $base, $local ), 200 );
	}

	/**
	 * "Open dashboard": a single-use sign-in link to the account dashboard (2-minute expiry). Administrators only, like
	 * every admin route; the link is opened in a new tab by the browser.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function dashboard_link() {
		$res = Api_Client::request( 'POST', '/v1/site/dashboard-link', array() );
		if ( is_wp_error( $res ) ) {
			return $res;
		}
		$url = isset( $res['url'] ) ? esc_url_raw( (string) $res['url'], array( 'https' ) ) : '';
		if ( '' === $url ) {
			return new WP_Error( 'abai_bad_response', __( 'The service returned an unexpected response.', 'oyen-writer' ), array( 'status' => 502 ) );
		}
		return new WP_REST_Response(
			array(
				'url'        => $url,
				'expires_at' => isset( $res['expires_at'] ) ? (int) $res['expires_at'] : 0,
			),
			200
		);
	}

	/**
	 * Step 1 of connecting: email a code.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function connect_start( WP_REST_Request $request ) {
		$body  = self::body( $request );
		$email = isset( $body['email'] ) ? sanitize_email( (string) $body['email'] ) : '';
		if ( ! is_email( $email ) ) {
			return new WP_Error( 'abai_bad_email', __( 'Please enter a valid email address.', 'oyen-writer' ), array( 'status' => 400 ) );
		}
		return self::respond( Api_Client::request( 'POST', '/v1/auth/start', array( 'email' => $email ), false ) );
	}

	/**
	 * Step 2 of connecting: verify the code, store the credentials, start the first sync.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function connect_verify( WP_REST_Request $request ) {
		$body  = self::body( $request );
		$email = isset( $body['email'] ) ? sanitize_email( (string) $body['email'] ) : '';
		$code  = isset( $body['code'] ) ? preg_replace( '/\D/', '', (string) $body['code'] ) : '';
		if ( ! is_email( $email ) || 6 !== strlen( (string) $code ) ) {
			return new WP_Error( 'abai_bad_code', __( 'Enter the 6-digit code from your email.', 'oyen-writer' ), array( 'status' => 400 ) );
		}
		$res = Api_Client::request(
			'POST',
			'/v1/auth/verify',
			array(
				'email' => $email,
				'code'  => $code,
				'site'  => Profile::for_connect(),
			),
			false
		);
		if ( is_wp_error( $res ) ) {
			return $res;
		}
		return self::store_connection( $res );
	}

	/**
	 * Save the credentials the service returned and start the first sync.
	 *
	 * @param array $res Response containing site_id, site_key and site_secret.
	 * @return WP_REST_Response|WP_Error
	 */
	private static function store_connection( array $res ) {
		if ( empty( $res['site_id'] ) || empty( $res['site_key'] ) || empty( $res['site_secret'] ) ) {
			return new WP_Error( 'abai_bad_response', __( 'The service returned an unexpected response.', 'oyen-writer' ), array( 'status' => 502 ) );
		}
		Options::save_credentials( $res['site_id'], $res['site_key'], $res['site_secret'] );
		// The administrator who connected the site is the fallback author for delivered posts (Delivery::author()).
		// Set only when a signed-in administrator connects; the Google tab collected by another page keeps the earlier value.
		if ( current_user_can( 'manage_options' ) ) {
			Options::set_connected_by( get_current_user_id() );
		}
		Sync::schedule();
		Sync::posts(); // Best effort; the daily job retries.
		return new WP_REST_Response( array( 'connected' => true ), 200 );
	}

	/**
	 * Send the owner's feedback to us. Only what they typed (and an article id) is sent, and only when
	 * they press Send.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function feedback( WP_REST_Request $request ) {
		$body    = self::body( $request );
		$payload = array(
			'kind'    => isset( $body['kind'] ) ? sanitize_key( (string) $body['kind'] ) : '',
			'message' => isset( $body['message'] ) ? sanitize_textarea_field( (string) $body['message'] ) : '',
		);
		if ( ! empty( $body['article_id'] ) ) {
			$payload['article_id'] = sanitize_text_field( (string) $body['article_id'] );
		}
		return self::respond( Api_Client::request( 'POST', '/v1/site/feedback', $payload ) );
	}

	/**
	 * The owner's affiliate links and ad slots (stored on this site only).
	 *
	 * @return WP_REST_Response
	 */
	public static function monetize_get() {
		return new WP_REST_Response( Monetize::get(), 200 );
	}

	/**
	 * Save the owner's affiliate links and ad slots. Stored on this site only; nothing is sent to the service.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public static function monetize_save( WP_REST_Request $request ) {
		// Monetize::save() validates and sanitizes each field itself (phrases, URLs, numbers); it accepts no markup or scripts.
		$raw = $request->get_json_params();
		return new WP_REST_Response( Monetize::save( is_array( $raw ) ? $raw : array() ), 200 );
	}

	/**
	 * Connection health: everything the owner (or support) needs to see why something is not arriving.
	 * Nothing here is sent anywhere; it is read by this screen only.
	 *
	 * @return WP_REST_Response
	 */
	public static function health() {
		// Only contact the service once the owner has connected; before that, nothing leaves the site.
		$connected = Options::is_connected();
		$reachable = null;
		if ( $connected ) {
			$reachable = ! is_wp_error( Api_Client::request( 'GET', '/v1/health', null, false ) );
		}
		return new WP_REST_Response(
			array(
				'service_reachable' => $reachable,
				'connected'         => $connected,
				'last_posts_sync'   => (int) Options::state( 'last_posts_sync', 0 ),
				'last_pull'         => (int) Options::state( 'last_pull', 0 ),
				'last_pull_error'   => (string) Options::state( 'last_pull_error', '' ),
				'wp_cron_disabled'  => defined( 'DISABLE_WP_CRON' ) && DISABLE_WP_CRON,
				'https'             => is_ssl(),
				'wp_version'        => get_bloginfo( 'version' ),
				'php_version'       => PHP_VERSION,
				'plugin_version'    => ABAI_VERSION,
				'memory_limit'      => (string) ini_get( 'memory_limit' ),
				'site_url'          => home_url(),
			),
			200
		);
	}

	/**
	 * The walkthrough video shown on Home and while the first article is written. It comes from our server so it can
	 * be changed without a plugin update. Before the site is connected nothing is requested (the readme promise) and
	 * the answer is "no video". After connecting, the config is fetched once and cached for an hour. The browser only
	 * contacts YouTube when the owner presses play.
	 *
	 * @return WP_REST_Response
	 */
	public static function video() {
		$none = array( 'youtube_id' => null );
		if ( ! Options::is_connected() ) {
			return new WP_REST_Response( $none, 200 );
		}
		$cached = get_transient( 'abai_hero_video' );
		if ( is_array( $cached ) ) {
			return new WP_REST_Response( $cached, 200 );
		}
		$res   = Api_Client::request( 'GET', '/v1/public/video', null, false );
		$video = is_wp_error( $res ) ? $none : self::clean_video( $res );
		set_transient( 'abai_hero_video', $video, is_wp_error( $res ) ? 10 * MINUTE_IN_SECONDS : HOUR_IN_SECONDS );
		return new WP_REST_Response( $video, 200 );
	}

	/**
	 * Keep only what the player needs, validated: an 11-character YouTube id, a plain-text title, whole-second
	 * duration and chapters. Anything else means "no video".
	 *
	 * @param array $res Decoded service answer.
	 * @return array
	 */
	private static function clean_video( array $res ) {
		$id = isset( $res['youtube_id'] ) && is_string( $res['youtube_id'] ) ? $res['youtube_id'] : '';
		if ( ! preg_match( '/^[A-Za-z0-9_-]{11}$/', $id ) ) {
			return array( 'youtube_id' => null );
		}
		$chapters = array();
		if ( isset( $res['chapters'] ) && is_array( $res['chapters'] ) ) {
			foreach ( array_slice( $res['chapters'], 0, 12 ) as $c ) {
				if ( is_array( $c ) && isset( $c['t'], $c['label'] ) && is_numeric( $c['t'] ) && $c['t'] >= 0 ) {
					$label = sanitize_text_field( (string) $c['label'] );
					if ( '' !== $label ) {
						$chapters[] = array(
							't'     => (int) $c['t'],
							'label' => $label,
						);
					}
				}
			}
		}
		return array(
			'youtube_id' => $id,
			'title'      => isset( $res['title'] ) ? sanitize_text_field( (string) $res['title'] ) : '',
			'duration_s' => isset( $res['duration_s'] ) && is_numeric( $res['duration_s'] ) ? (int) $res['duration_s'] : null,
			'chapters'   => $chapters,
		);
	}

	/**
	 * Which sign-in methods the connect screen offers: "Continue with Google" and "Email me a code" (a 6-digit code
	 * the service emails; see connect_start() and connect_verify()). Answered locally; it does not contact the service.
	 *
	 * @return WP_REST_Response
	 */
	public static function connect_methods() {
		return new WP_REST_Response(
			array(
				'google' => true,
				'email'  => true,
			),
			200
		);
	}

	/**
	 * Start "Continue with Google": the service returns a confirm-page address to open, and we keep the
	 * secret poll token here (never in the browser) so only this site can collect the credentials.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function google_start() {
		$res = Api_Client::request( 'POST', '/v1/auth/google/start', array( 'site' => Profile::for_connect() ), false );
		if ( is_wp_error( $res ) ) {
			return $res;
		}
		$id    = isset( $res['connect_id'] ) ? preg_replace( '/[^A-Za-z0-9_-]/', '', (string) $res['connect_id'] ) : '';
		$token = isset( $res['poll_token'] ) ? preg_replace( '/[^A-Za-z0-9_-]/', '', (string) $res['poll_token'] ) : '';
		$url   = isset( $res['url'] ) ? esc_url_raw( (string) $res['url'], array( 'https' ) ) : '';
		if ( '' === $id || '' === $token || '' === $url ) {
			return new WP_Error( 'abai_bad_response', __( 'The service returned an unexpected response.', 'oyen-writer' ), array( 'status' => 502 ) );
		}
		set_transient(
			'abai_google_connect',
			array(
				'id'    => $id,
				'token' => $token,
			),
			20 * MINUTE_IN_SECONDS
		);
		return new WP_REST_Response( array( 'url' => $url ), 200 );
	}

	/**
	 * Ask the service whether the Google sign-in finished; if so, store the credentials it hands over (once).
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function google_poll() {
		$poll = self::collect_google_connect();
		if ( isset( $poll['error'] ) ) {
			return $poll['error'];
		}
		return new WP_REST_Response( $poll, 200 );
	}

	/**
	 * Ask the service whether the Google sign-in finished; if so, store the credentials it hands over (once).
	 * Used by the poll route (the tab that started the sign-in) and by the status route (any Oyen Writer page that
	 * loads while a sign-in is in progress, e.g. the tab Google sends back to WordPress).
	 *
	 * @return array{status:string,message?:string,waiting_for?:string,hiccup?:bool,error?:WP_Error}
	 */
	private static function collect_google_connect() {
		$pending = get_transient( 'abai_google_connect' );
		if ( ! is_array( $pending ) || empty( $pending['id'] ) || empty( $pending['token'] ) ) {
			if ( Options::is_connected() ) {
				return array( 'status' => 'ready' ); // Another tab finished it.
			}
			return array(
				'status'  => 'expired',
				'message' => __( 'This sign-in link expired. Press Continue with Google to start again.', 'oyen-writer' ),
			);
		}
		$res = Api_Client::request( 'GET', '/v1/auth/google/poll?c=' . rawurlencode( $pending['id'] ) . '&t=' . rawurlencode( $pending['token'] ), null, false );
		if ( is_wp_error( $res ) ) {
			// A network blip is not a failure: keep waiting and let the screen count hiccups.
			return array(
				'status' => 'pending',
				'hiccup' => true,
			);
		}
		$status = isset( $res['status'] ) ? sanitize_key( (string) $res['status'] ) : 'pending';
		if ( 'ready' === $status && isset( $res['credentials'] ) && is_array( $res['credentials'] ) ) {
			delete_transient( 'abai_google_connect' );
			$stored = self::store_connection( $res['credentials'] );
			if ( is_wp_error( $stored ) ) {
				return array(
					'status' => 'failed',
					'error'  => $stored,
				);
			}
			return array( 'status' => 'ready' );
		}
		if ( 'failed' === $status || 'expired' === $status || 'claimed' === $status ) {
			delete_transient( 'abai_google_connect' );
			if ( 'claimed' === $status && Options::is_connected() ) {
				return array( 'status' => 'ready' ); // Another tab collected it a moment ago.
			}
			$messages = array(
				'failed'  => __( 'Google sign-in did not finish. Press Continue with Google to try again.', 'oyen-writer' ),
				'expired' => __( 'This sign-in link expired. Press Continue with Google to start again.', 'oyen-writer' ),
				'claimed' => __( 'This sign-in link was already used. Press Continue with Google to start again.', 'oyen-writer' ),
			);
			$message  = isset( $res['message'] ) ? sanitize_text_field( (string) $res['message'] ) : '';
			return array(
				'status'  => $status,
				'message' => '' !== $message ? $message : $messages[ $status ],
			);
		}
		return array(
			'status'      => $status,
			'message'     => isset( $res['message'] ) ? sanitize_text_field( (string) $res['message'] ) : '',
			// The owner is choosing, on our website, which site to move Oyen Writer from (plan site limit).
			'waiting_for' => isset( $res['waiting_for'] ) ? sanitize_key( (string) $res['waiting_for'] ) : '',
		);
	}

	/**
	 * Save settings (validated again by the service).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function save_settings( WP_REST_Request $request ) {
		$body = self::body( $request );
		if ( ! empty( $body['default_author'] ) ) {
			Options::remember_author( (int) $body['default_author'], true );
		}
		return self::respond( Api_Client::request( 'PUT', '/v1/site/settings', $body ) );
	}

	/**
	 * Turn autopilot on or off.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function set_autopilot( WP_REST_Request $request ) {
		$body = self::body( $request );
		return self::respond( Api_Client::request( 'PUT', '/v1/site/autopilot', array( 'enabled' => ! empty( $body['enabled'] ) ) ) );
	}

	/**
	 * Start the free article.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function free_article() {
		return self::respond( Api_Client::request( 'POST', '/v1/site/free-article', array() ) );
	}

	/**
	 * Article log, with links to edit the posts.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function articles() {
		Sync::pull( false );
		$res = Api_Client::request( 'GET', '/v1/site/articles' );
		if ( is_wp_error( $res ) ) {
			return $res;
		}
		foreach ( $res['articles'] as $i => $article ) {
			$res['articles'][ $i ]['edit_url'] = ! empty( $article['wp_post_id'] ) ? self::edit_url( (int) $article['wp_post_id'] ) : null;
			if ( ! empty( $article['wp_post_id'] ) ) {
				$res['articles'][ $i ] = array_merge( $res['articles'][ $i ], self::post_extras( (int) $article['wp_post_id'] ) );
			}
		}
		return new WP_REST_Response( $res, 200 );
	}

	/**
	 * One article with its quality report.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function article( WP_REST_Request $request ) {
		Sync::pull( false );
		$res = Api_Client::request( 'GET', '/v1/site/articles/' . rawurlencode( (string) $request['id'] ) );
		if ( is_wp_error( $res ) ) {
			return $res;
		}
		$res['edit_url'] = ! empty( $res['wp_post_id'] ) ? self::edit_url( (int) $res['wp_post_id'] ) : null;
		$res['view_url'] = ! empty( $res['wp_post_id'] ) ? get_permalink( (int) $res['wp_post_id'] ) : null;
		if ( ! empty( $res['wp_post_id'] ) ) {
			$res = array_merge( $res, self::post_extras( (int) $res['wp_post_id'] ) );
		}
		return new WP_REST_Response( $res, 200 );
	}

	/**
	 * Featured image and current status of a delivered post, for the article list and detail views.
	 *
	 * @param int $post_id Post id.
	 * @return array {image_url:string|null, post_status:string|null}
	 */
	private static function post_extras( $post_id ) {
		$image  = get_the_post_thumbnail_url( $post_id, 'large' );
		$status = get_post_status( $post_id );
		return array(
			'image_url'   => $image ? $image : null,
			'post_status' => $status ? $status : null,
		);
	}

	/**
	 * Link to edit a post, only if it exists.
	 *
	 * @param int $post_id Post id.
	 * @return string|null
	 */
	private static function edit_url( $post_id ) {
		$url = get_edit_post_link( $post_id, 'raw' );
		return $url ? $url : null;
	}

	/**
	 * Upcoming topics (of one campaign, or of the primary campaign).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function topics( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'GET', '/v1/site/topics' . self::campaign_query( $request ) ) );
	}

	/**
	 * The "?campaign=<id>" suffix when the screen asked for one campaign's topics, otherwise ''.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return string
	 */
	private static function campaign_query( WP_REST_Request $request ) {
		$id = (string) $request->get_param( 'campaign' );
		return preg_match( '/^[0-9a-fA-F-]{32,36}$/', $id ) ? '?campaign=' . rawurlencode( $id ) : '';
	}

	/**
	 * Add a topic of the member's own.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function add_topic( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'POST', '/v1/site/topics' . self::campaign_query( $request ), self::body( $request ) ) );
	}

	/**
	 * The article templates the service offers (Studio gallery).
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function templates() {
		return self::respond( Api_Client::request( 'GET', '/v1/site/templates' ) );
	}

	/**
	 * Studio: write one article now from a template (the service validates and applies the plan limits).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function studio( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'POST', '/v1/site/studio', self::body( $request ) ) );
	}

	/**
	 * A few article ideas for the owner to approve during setup.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function topic_ideas( WP_REST_Request $request ) {
		$body  = self::body( $request );
		$angle = isset( $body['angle'] ) ? sanitize_text_field( (string) $body['angle'] ) : '';
		// An optional direction for the ideas (for example "for beginners" or "Christmas").
		return self::respond( Api_Client::request( 'POST', '/v1/site/topic-ideas' . self::campaign_query( $request ), '' !== $angle ? array( 'angle' => mb_substr( $angle, 0, 200 ) ) : array() ) );
	}

	/**
	 * Save the ideas the owner picked as their own topics.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function topics_bulk( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'POST', '/v1/site/topics/bulk' . self::campaign_query( $request ), self::body( $request ) ) );
	}

	/**
	 * Reorder topics.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function order_topics( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'PUT', '/v1/site/topics/order', self::body( $request ) ) );
	}

	/**
	 * Remove a topic.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function delete_topic( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'DELETE', '/v1/site/topics/' . rawurlencode( (string) $request['id'] ) ) );
	}

	/**
	 * A Stripe Checkout URL (the screen opens it in a new tab).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function checkout( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'POST', '/v1/billing/checkout', self::billing_order( self::body( $request ) ) ) );
	}

	/**
	 * The Writer billing order the plugin forwards (docs/BILLING-CONTRACT.md §2.1): {writer_plan, interval, tier?}.
	 * Every value is checked against a fixed list. The service keeps anything else on the account's subscription as it
	 * is (writer_only), so a plan change made here never adds or removes another Oyen product.
	 *
	 * @param array $body Sanitized request body.
	 * @return array
	 */
	private static function billing_order( array $body ) {
		$tier     = ! empty( $body['tier'] ) && preg_match( '/^\d{1,6}$/', (string) $body['tier'] ) ? (string) $body['tier'] : '';
		$plan     = isset( $body['writer_plan'] ) ? sanitize_key( (string) $body['writer_plan'] ) : '';
		$interval = isset( $body['interval'] ) ? sanitize_key( (string) $body['interval'] ) : 'monthly';
		$payload  = array(
			'writer_plan' => in_array( $plan, array( 'starter', 'growth', 'pro', 'agency', 'scale' ), true ) ? $plan : null,
			'writer_only' => true,
			'interval'    => in_array( $interval, array( 'yearly', 'year' ), true ) ? 'yearly' : 'monthly',
		);
		if ( '' !== $tier ) {
			$payload['tier'] = $tier; // Only the Scale plan has volume steps.
		}
		return $payload;
	}

	/**
	 * What a change would do, for the confirm screen: Stripe's exact amount due today and the bill after it.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function billing_preview( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'POST', '/v1/billing/preview', self::billing_order( self::body( $request ) ) ) );
	}

	/**
	 * The live subscription (plan, interval, renewal date, cancelled or not), for managing it right here.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function billing_state() {
		return self::respond( Api_Client::request( 'GET', '/v1/billing/state' ) );
	}

	/**
	 * Undo a change waiting for the next renewal (a downgrade or yearly → monthly; spec 8.4).
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function billing_pending_cancel() {
		return self::respond( Api_Client::request( 'POST', '/v1/billing/pending/cancel', array() ) );
	}

	/**
	 * Switch plan, interval or Scale volume on the existing subscription (no Stripe page).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function billing_change( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'POST', '/v1/billing/change', self::billing_order( self::body( $request ) ) ) );
	}

	/**
	 * Cancel the Oyen Writer plan at the end of the current billing period. Anything else on the account is managed elsewhere.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function billing_cancel() {
		return self::respond( Api_Client::request( 'POST', '/v1/billing/cancel', array( 'what' => 'writer' ) ) );
	}

	/**
	 * Undo a cancellation before the period ends.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function billing_resume() {
		return self::respond( Api_Client::request( 'POST', '/v1/billing/resume', array() ) );
	}

	/**
	 * A Stripe Customer Portal URL.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function portal() {
		return self::respond( Api_Client::request( 'POST', '/v1/billing/portal-link', array() ) );
	}

	/**
	 * Publish a draft that we created ("Publish now" on the first-article screen). Only posts
	 * created by this plugin can be published this way.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function publish( WP_REST_Request $request ) {
		$body    = self::body( $request );
		$post_id = isset( $body['wp_post_id'] ) ? (int) $body['wp_post_id'] : 0;
		if ( $post_id <= 0 || ! get_post_meta( $post_id, Delivery::META_GENERATED, true ) || ! current_user_can( 'publish_post', $post_id ) ) {
			return new WP_Error( 'abai_cannot_publish', __( 'That post cannot be published from here.', 'oyen-writer' ), array( 'status' => 403 ) );
		}
		$result = wp_update_post(
			array(
				'ID'          => $post_id,
				'post_status' => 'publish',
			),
			true
		);
		if ( is_wp_error( $result ) ) {
			return new WP_Error( 'abai_publish_failed', __( 'WordPress could not publish the post.', 'oyen-writer' ), array( 'status' => 500 ) );
		}
		return new WP_REST_Response(
			array(
				'wp_post_id' => $post_id,
				'url'        => get_permalink( $post_id ),
			),
			200
		);
	}

	/**
	 * Sync existing posts now.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function sync() {
		$n = Sync::posts();
		return is_wp_error( $n ) ? $n : new WP_REST_Response( array( 'synced' => $n ), 200 );
	}

	/**
	 * Check for waiting deliveries now.
	 *
	 * @return WP_REST_Response
	 */
	public static function pull() {
		return new WP_REST_Response( Sync::pull( true ), 200 );
	}

	/**
	 * Disconnect. Published posts are never touched.
	 *
	 * @return WP_REST_Response
	 */
	public static function disconnect() {
		if ( Options::is_connected() ) {
			Api_Client::request( 'DELETE', '/v1/site' ); // Best effort: we disconnect locally either way.
		}
		Options::clear();
		delete_transient( 'abai_hero_video' );
		return new WP_REST_Response( array( 'connected' => false ), 200 );
	}

	// ------------------------------------------------------------------ campaigns (0.2.0)

	/**
	 * The service path of the campaign in the route.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return string
	 */
	private static function campaign_path( WP_REST_Request $request ) {
		return '/v1/site/campaigns/' . rawurlencode( (string) $request['id'] );
	}

	/**
	 * A campaign body: the usual sanitizing, with product links kept as valid URLs.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array
	 */
	private static function campaign_body( WP_REST_Request $request ) {
		$body = self::body( $request );
		$raw  = $request->get_json_params();
		if ( isset( $raw['monetize']['products'] ) && is_array( $raw['monetize']['products'] ) ) {
			foreach ( $raw['monetize']['products'] as $i => $p ) {
				if ( isset( $body['monetize']['products'][ $i ] ) && is_array( $p ) && isset( $p['url'] ) ) {
					$body['monetize']['products'][ $i ]['url'] = esc_url_raw( trim( (string) $p['url'] ), array( 'https', 'http' ) );
				}
			}
		}
		// The campaign's author, picked here by an administrator, is remembered on this site: delivery accepts an
		// author from the service only if it is one of these (Delivery::author()).
		if ( ! empty( $body['settings']['default_author'] ) ) {
			Options::remember_author( (int) $body['settings']['default_author'] );
		}
		return $body;
	}

	/**
	 * All campaigns of this site, with the plan's limits.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function campaigns() {
		return self::respond( Api_Client::request( 'GET', '/v1/site/campaigns' ) );
	}

	/**
	 * Create a campaign (a draft unless asked otherwise; the service enforces the plan's limits).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function campaign_create( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'POST', '/v1/site/campaigns', self::campaign_body( $request ) ) );
	}

	/**
	 * One campaign.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function campaign_get( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'GET', self::campaign_path( $request ) ) );
	}

	/**
	 * Save a campaign.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function campaign_save( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'PUT', self::campaign_path( $request ), self::campaign_body( $request ) ) );
	}

	/**
	 * Delete a campaign (never the last one).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function campaign_delete( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'DELETE', self::campaign_path( $request ) ) );
	}

	/**
	 * Turn a campaign on, pause it, or put it back to draft.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function campaign_status( WP_REST_Request $request ) {
		$body = self::body( $request );
		return self::respond( Api_Client::request( 'PUT', self::campaign_path( $request ) . '/status', array( 'status' => isset( $body['status'] ) ? sanitize_key( (string) $body['status'] ) : '' ) ) );
	}

	/**
	 * Copy a campaign as a draft.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function campaign_duplicate( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'POST', self::campaign_path( $request ) . '/duplicate', array() ) );
	}

	/**
	 * Write one article now in a campaign.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function campaign_write( WP_REST_Request $request ) {
		return self::respond( Api_Client::request( 'POST', self::campaign_path( $request ) . '/write', self::body( $request ) ) );
	}

	/**
	 * What autopilot writes next, across the active campaigns.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public static function queue() {
		return self::respond( Api_Client::request( 'GET', '/v1/site/queue?limit=20' ) );
	}

	/**
	 * This site's post categories, for the campaign editor.
	 *
	 * @return WP_REST_Response
	 */
	public static function categories() {
		$terms = get_terms(
			array(
				'taxonomy'   => 'category',
				'hide_empty' => false,
				'number'     => 200,
			)
		);
		$names = array();
		if ( ! is_wp_error( $terms ) ) {
			foreach ( $terms as $term ) {
				$names[] = html_entity_decode( $term->name, ENT_QUOTES, 'UTF-8' );
			}
		}
		return new WP_REST_Response( array( 'categories' => $names ), 200 );
	}
}

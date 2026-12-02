<?php
/**
 * Plugin bootstrap.
 *
 * @package Abai
 */

namespace Abai;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Wires WordPress hooks. Contains no network calls of its own.
 */
final class Plugin {

	const MENU_SLUG = 'oyen-writer';

	/**
	 * Hook everything up.
	 *
	 * @return void
	 */
	public static function init() {
		add_filter( 'cron_schedules', array( Sync::class, 'cron_schedules' ) ); // phpcs:ignore WordPress.WP.CronInterval.ChangeDetected -- a 15 minute interval is the documented design.
		add_action( Sync::PULL_HOOK, array( Sync::class, 'cron_pull' ) );
		add_action( Sync::DAILY_HOOK, array( Sync::class, 'cron_posts' ) );
		add_action( 'rest_api_init', array( Rest::class, 'register' ) );
		add_filter( 'rest_request_after_callbacks', array( Rest::class, 'after_admin_write' ), 10, 3 );
		add_action( 'admin_menu', array( __CLASS__, 'register_menu' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue_assets' ) );
		add_filter( 'plugin_action_links_' . plugin_basename( ABAI_FILE ), array( __CLASS__, 'action_links' ) );
		Seo::init();
		Monetize::init();
		Sync::schedule(); // Idempotent. Recurring jobs are no-ops until the site is connected.
	}

	/**
	 * Activation: schedule jobs only. No network access.
	 *
	 * @return void
	 */
	public static function activate() {
		add_filter( 'cron_schedules', array( Sync::class, 'cron_schedules' ) ); // phpcs:ignore WordPress.WP.CronInterval.ChangeDetected
		Sync::schedule();
	}

	/**
	 * Deactivation: stop the jobs. Credentials stay so reactivating keeps the connection.
	 *
	 * @return void
	 */
	public static function deactivate() {
		Sync::unschedule();
	}

	/**
	 * Add the top-level admin page. Restricted to administrators.
	 *
	 * @return void
	 */
	public static function register_menu() {
		add_menu_page(
			__( 'Oyen Writer', 'oyen-writer' ),
			__( 'Oyen Writer', 'oyen-writer' ),
			'manage_options',
			self::MENU_SLUG,
			array( __CLASS__, 'render_page' ),
			'dashicons-edit-large',
			58
		);
	}

	/**
	 * "Open" link on the Plugins screen.
	 *
	 * @param array $links Existing links.
	 * @return array
	 */
	public static function action_links( $links ) {
		array_unshift( $links, '<a href="' . esc_url( admin_url( 'admin.php?page=' . self::MENU_SLUG ) ) . '">' . esc_html__( 'Open', 'oyen-writer' ) . '</a>' );
		return $links;
	}

	/**
	 * The mount point for the React app.
	 *
	 * @return void
	 */
	public static function render_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to access this page.', 'oyen-writer' ) );
		}
		echo '<div class="wrap"><div id="abai-root"></div><noscript>' . esc_html__( 'Oyen Writer needs JavaScript to run.', 'oyen-writer' ) . '</noscript></div>';
	}

	/**
	 * Load the compiled admin app on our page only. All assets are local (no CDNs).
	 *
	 * @param string $hook_suffix Current admin page hook.
	 * @return void
	 */
	public static function enqueue_assets( $hook_suffix ) {
		if ( 'toplevel_page_' . self::MENU_SLUG !== $hook_suffix ) {
			return;
		}
		$asset_file = ABAI_DIR . 'build/index.asset.php';
		if ( ! file_exists( $asset_file ) ) {
			return; // Not built yet.
		}
		$asset = include $asset_file;
		wp_enqueue_script( 'abai-admin', ABAI_URL . 'build/index.js', $asset['dependencies'], $asset['version'], true );
		wp_enqueue_style( 'abai-admin', ABAI_URL . 'build/index.css', array( 'wp-components' ), $asset['version'] );
		wp_set_script_translations( 'abai-admin', 'oyen-writer' );
		wp_add_inline_script(
			'abai-admin',
			'window.abaiConfig = ' . wp_json_encode(
				array(
					'namespace' => Rest::NS,
					'version'   => ABAI_VERSION,
					'adminUrl'  => admin_url(),
					'ajaxUrl'   => admin_url( 'admin-ajax.php' ),
					'postsUrl'  => admin_url( 'edit.php' ),
					'assetsUrl' => ABAI_URL . 'assets/',
				)
			) . ';',
			'before'
		);
	}
}

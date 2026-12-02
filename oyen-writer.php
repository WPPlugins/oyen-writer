<?php
/**
 * Plugin Name:       Oyen Writer – AI Blog Writer & Auto Publisher
 * Description:       Connects your site to the Oyen Writer service, which plans topics, writes SEO articles with images, and delivers them to your site on a schedule.
 * Version:           0.5.0
 * Requires at least: 6.6
 * Requires PHP:      7.4
 * Author:            Oyen Studios
 * Author URI:        https://oyenstudios.com
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       oyen-writer
 *
 * @package Abai
 */

namespace Abai;

if ( ! defined( 'ABSPATH' ) ) {
	exit; // Block direct access.
}

define( 'ABAI_VERSION', '0.5.0' );
define( 'ABAI_FILE', __FILE__ );
define( 'ABAI_DIR', plugin_dir_path( __FILE__ ) );
define( 'ABAI_URL', plugin_dir_url( __FILE__ ) );

/*
 * The service address. Fixed in the released plugin; a developer can override it in wp-config.php
 * (define( 'ABAI_API_URL', 'https://staging.example/' )) to test against another environment.
 */
if ( ! defined( 'ABAI_API_URL' ) ) {
	define( 'ABAI_API_URL', 'https://api.oyenstudios.com' );
}

/**
 * Autoloader: Abai\Foo_Bar => includes/class-foo-bar.php.
 *
 * @param string $class_name Fully qualified class name.
 * @return void
 */
spl_autoload_register(
	static function ( $class_name ) {
		if ( 0 !== strpos( $class_name, 'Abai\\' ) ) {
			return;
		}
		$name = strtolower( str_replace( '_', '-', substr( $class_name, 5 ) ) );
		$file = ABAI_DIR . 'includes/class-' . $name . '.php';
		if ( is_readable( $file ) ) {
			require_once $file;
		}
	}
);

register_activation_hook( __FILE__, array( Plugin::class, 'activate' ) );
register_deactivation_hook( __FILE__, array( Plugin::class, 'deactivate' ) );

/*
 * Nothing in this plugin contacts our servers until the site owner starts the connect flow
 * (WordPress.org guideline). Every network path checks for stored credentials first.
 */
Plugin::init();

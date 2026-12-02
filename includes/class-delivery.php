<?php
/**
 * Turns a delivered article into a WordPress post.
 *
 * @package Abai
 */

namespace Abai;

use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Creates posts from article payloads. Idempotent: the same article id never creates a second post.
 */
final class Delivery {

	const META_ARTICLE_ID = '_abai_article_id';
	const META_COMPLETE   = '_abai_complete';
	const META_GENERATED  = '_abai_generated';
	const META_ASSETS     = '_abai_assets';
	const LOCK_PREFIX     = 'abai_lock_';
	const LOCK_TTL        = 600;
	const MAX_ASSETS      = 8;
	const ALLOWED_BLOCKS  = array(
		'core/paragraph',
		'core/heading',
		'core/list',
		'core/list-item',
		'core/image',
		'core/quote',
		'core/table',
		'core/separator',
		'core/details',
		'core/group',
		'core/columns',
		'core/column',
		'core/buttons',
		'core/button',
		'core/code',
		'core/preformatted',
		'core/pullquote',
		'core/spacer',
	);

	/**
	 * Create (or return) the post for an article payload.
	 *
	 * @param array $payload Article payload from the service.
	 * @return array|WP_Error {wp_post_id, url, duplicate}
	 */
	public static function handle( array $payload ) {
		$article_id = isset( $payload['article_id'] ) ? sanitize_text_field( (string) $payload['article_id'] ) : '';
		if ( ! preg_match( '/^[0-9a-f-]{36}$/i', $article_id ) ) {
			return new WP_Error( 'abai_bad_payload', __( 'Invalid article id.', 'oyen-writer' ), array( 'status' => 400 ) );
		}
		$title = isset( $payload['title'] ) ? sanitize_text_field( (string) $payload['title'] ) : '';
		$html  = isset( $payload['html'] ) ? (string) $payload['html'] : '';
		if ( '' === $title || '' === $html ) {
			return new WP_Error( 'abai_bad_payload', __( 'The article is missing its title or content.', 'oyen-writer' ), array( 'status' => 400 ) );
		}

		// One delivery per article at a time: a push and a pull racing each other must not create two posts.
		$lock = self::LOCK_PREFIX . md5( $article_id );
		if ( ! self::acquire_lock( $lock, self::LOCK_TTL ) ) {
			return new WP_Error( 'abai_busy', __( 'This article is already being delivered. Please try again in a moment.', 'oyen-writer' ), array( 'status' => 409 ) );
		}
		try {
			return self::deliver( $payload, $article_id, $title, $html );
		} finally {
			delete_option( $lock );
		}
	}

	/**
	 * Take an atomic lock stored as an autoload-off option. add_option() only succeeds for one caller;
	 * a lock older than $ttl seconds (a request that died) is taken over.
	 *
	 * @param string $name Option name.
	 * @param int    $ttl  Seconds after which the lock counts as stale.
	 * @return bool True when this request now holds the lock.
	 */
	public static function acquire_lock( $name, $ttl ) {
		if ( add_option( $name, time(), '', false ) ) {
			return true;
		}
		$taken = (int) get_option( $name, 0 );
		if ( $taken > time() - (int) $ttl ) {
			return false;
		}
		delete_option( $name );
		return (bool) add_option( $name, time(), '', false );
	}

	/**
	 * Create or resume the post. Runs while holding the article lock.
	 *
	 * @param array  $payload    Article payload.
	 * @param string $article_id Validated article id.
	 * @param string $title      Sanitized title.
	 * @param string $html       Raw block markup.
	 * @return array|WP_Error
	 */
	private static function deliver( array $payload, $article_id, $title, $html ) {
		// Idempotency: a finished post is returned as is; an interrupted one is resumed, not duplicated.
		$existing = self::find_post( $article_id );
		if ( $existing && get_post_meta( $existing, self::META_COMPLETE, true ) ) {
			return array(
				'wp_post_id' => $existing,
				'url'        => (string) get_permalink( $existing ),
				'duplicate'  => true,
			);
		}

		$wants_publish = isset( $payload['publish_mode'] ) && 'publish' === $payload['publish_mode'] && empty( $payload['held_for_review'] );
		$defaults      = isset( $payload['defaults'] ) && is_array( $payload['defaults'] ) ? $payload['defaults'] : array();
		$seo           = isset( $payload['seo'] ) && is_array( $payload['seo'] ) ? $payload['seo'] : array();

		$post_id = $existing;
		if ( ! $post_id ) {
			$post_id = wp_insert_post(
				array(
					'post_type'    => 'post',
					'post_status'  => 'draft', // Always a draft until everything is in place.
					'post_title'   => $title,
					'post_name'    => isset( $payload['slug'] ) ? sanitize_title( (string) $payload['slug'] ) : '',
					'post_excerpt' => isset( $payload['excerpt'] ) ? sanitize_textarea_field( (string) $payload['excerpt'] ) : '',
					'post_author'  => self::author( isset( $defaults['author'] ) ? (int) $defaults['author'] : 0 ),
					'post_content' => '',
				),
				true
			);
			if ( is_wp_error( $post_id ) ) {
				return new WP_Error( 'abai_insert_failed', __( 'WordPress could not create the post.', 'oyen-writer' ), array( 'status' => 500 ) );
			}
			update_post_meta( $post_id, self::META_ARTICLE_ID, $article_id );
			update_post_meta( $post_id, self::META_GENERATED, 1 );
		}

		// Images first: the final content needs the real URLs.
		$assets   = isset( $payload['assets'] ) && is_array( $payload['assets'] ) ? $payload['assets'] : array();
		$resolved = array();
		$base     = sanitize_title( $title );
		$index    = 0;
		// Images already imported by an interrupted attempt are reused, not downloaded again.
		$imported = get_post_meta( $post_id, self::META_ASSETS, true );
		$imported = is_array( $imported ) ? $imported : array();
		foreach ( $assets as $asset ) {
			if ( ! is_array( $asset ) || empty( $asset['asset_id'] ) ) {
				continue;
			}
			if ( $index >= self::MAX_ASSETS ) {
				break; // Assets past the cap keep their placeholder, which finalize_content() removes.
			}
			++$index;
			$key = md5( isset( $asset['url'] ) ? (string) $asset['url'] : (string) $asset['asset_id'] );
			if ( ! empty( $imported[ $key ] ) && 'attachment' === get_post_type( (int) $imported[ $key ] ) ) {
				$attachment_id = (int) $imported[ $key ];
			} else {
				$attachment_id = self::sideload( $asset, (int) $post_id, $base . '-' . $index );
				if ( ! is_wp_error( $attachment_id ) ) {
					$imported[ $key ] = (int) $attachment_id;
					update_post_meta( $post_id, self::META_ASSETS, $imported );
				}
			}
			$resolved[ (string) $asset['asset_id'] ] = is_wp_error( $attachment_id ) ? 0 : $attachment_id;
			if ( ! is_wp_error( $attachment_id ) && isset( $asset['role'] ) && 'featured' === $asset['role'] ) {
				set_post_thumbnail( $post_id, $attachment_id );
			}
		}

		$campaign = isset( $payload['campaign'] ) && is_array( $payload['campaign'] ) ? $payload['campaign'] : array();
		$content  = self::finalize_content( $html, $resolved );
		// 0.2.0: the campaign's AdSense units, placed by ID (no code from the service is ever written into the post).
		if ( ! empty( $campaign['adsense'] ) && is_array( $campaign['adsense'] ) ) {
			$content = Monetize::add_adsense_slots( $content, $campaign['adsense'] );
		}

		$update = wp_update_post(
			array(
				'ID'           => $post_id,
				'post_content' => $content,
				'post_status'  => $wants_publish ? 'publish' : 'draft',
			),
			true
		);
		if ( is_wp_error( $update ) ) {
			return new WP_Error( 'abai_update_failed', __( 'WordPress could not save the article.', 'oyen-writer' ), array( 'status' => 500 ) );
		}

		self::apply_taxonomy( (int) $post_id, $seo, $defaults, isset( $campaign['categories'] ) && is_array( $campaign['categories'] ) ? $campaign['categories'] : array() );
		Seo::apply( (int) $post_id, $seo );
		if ( isset( $payload['quality_score'] ) ) {
			update_post_meta( $post_id, '_abai_quality', (int) $payload['quality_score'] );
		}
		update_post_meta( $post_id, self::META_COMPLETE, 1 );
		Rest::forget_status(); // Home shows the new article next time it opens.

		return array(
			'wp_post_id' => (int) $post_id,
			'url'        => (string) get_permalink( $post_id ),
			'duplicate'  => false,
		);
	}

	/**
	 * Find the post created for an article.
	 *
	 * @param string $article_id Article id.
	 * @return int Post id or 0.
	 */
	public static function find_post( $article_id ) {
		$ids = get_posts(
			array(
				'post_type'     => 'post',
				'post_status'   => 'any',
				'numberposts'   => 1,
				'fields'        => 'ids',
				'no_found_rows' => true,
				// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key, WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- exact match on an indexed-by-use key, runs once per delivery.
				'meta_key'      => self::META_ARTICLE_ID,
				// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
				'meta_value'    => $article_id,
			)
		);
		return empty( $ids ) ? 0 : (int) $ids[0];
	}

	/**
	 * The post author, decided on this site. The author named in the payload is used only if the owner picked that
	 * user in this plugin's own screens (Options::authors()['allowed']) and the user can still edit posts. Otherwise:
	 * the site default author the owner chose, then the administrator who connected the site, then the first
	 * administrator.
	 *
	 * @param int $requested Author id named in the payload (0 for none).
	 * @return int
	 */
	public static function author( $requested ) {
		$requested = absint( $requested );
		$authors   = Options::authors();
		if ( $requested > 0 && in_array( $requested, $authors['allowed'], true ) && user_can( $requested, 'edit_posts' ) ) {
			return $requested;
		}
		foreach ( array( $authors['default'], $authors['connected_by'] ) as $candidate ) {
			if ( $candidate > 0 && user_can( $candidate, 'edit_posts' ) ) {
				return $candidate;
			}
		}
		$admins = get_users(
			array(
				'role'   => 'administrator',
				'number' => 1,
				'fields' => 'ID',
			)
		);
		return empty( $admins ) ? 1 : (int) $admins[0];
	}

	/**
	 * Category and tags.
	 *
	 * With a campaign (0.2.0) the post goes into every category the owner chose for it; names that do not exist yet
	 * are created now, on the first article that uses them (the owner typed them in the campaign, so this is their
	 * structure, not ours). Without one, the old behaviour: the best existing category only.
	 *
	 * @param int   $post_id    Post id.
	 * @param array $seo        SEO block.
	 * @param array $defaults   Member defaults.
	 * @param array $categories Campaign category names.
	 * @return void
	 */
	private static function apply_taxonomy( $post_id, array $seo, array $defaults, array $categories = array() ) {
		$ids = array();
		foreach ( array_slice( $categories, 0, 10 ) as $name ) {
			$name = trim( sanitize_text_field( (string) $name ) );
			if ( '' === $name || ( function_exists( 'mb_strlen' ) ? mb_strlen( $name ) : strlen( $name ) ) > 80 ) {
				continue;
			}
			$term = get_term_by( 'name', $name, 'category' );
			if ( ! $term ) {
				$made = wp_insert_term( $name, 'category' );
				if ( ! is_wp_error( $made ) ) {
					$ids[] = (int) $made['term_id'];
				} elseif ( $made->get_error_data( 'term_exists' ) ) {
					$ids[] = (int) $made->get_error_data( 'term_exists' );
				}
			} elseif ( ! is_wp_error( $term ) ) {
				$ids[] = (int) $term->term_id;
			}
		}
		if ( ! empty( $ids ) ) {
			wp_set_post_categories( $post_id, array_values( array_unique( $ids ) ) );
			if ( ! empty( $seo['tags'] ) && is_array( $seo['tags'] ) ) {
				wp_set_post_tags( $post_id, array_slice( array_map( 'sanitize_text_field', array_map( 'strval', $seo['tags'] ) ), 0, 6 ), false );
			}
			return;
		}

		$names = array();
		if ( ! empty( $seo['category'] ) ) {
			$names[] = (string) $seo['category'];
		}
		if ( ! empty( $defaults['category'] ) ) {
			$names[] = (string) $defaults['category'];
		}
		foreach ( $names as $name ) {
			$term = get_term_by( 'name', sanitize_text_field( $name ), 'category' );
			if ( $term && ! is_wp_error( $term ) ) {
				wp_set_post_categories( $post_id, array( (int) $term->term_id ) );
				break;
			}
		}
		if ( ! empty( $seo['tags'] ) && is_array( $seo['tags'] ) ) {
			$tags = array_slice( array_map( 'sanitize_text_field', array_map( 'strval', $seo['tags'] ) ), 0, 6 );
			wp_set_post_tags( $post_id, $tags, false );
		}
	}

	/**
	 * Replace image placeholders with real URLs, drop the ones that failed, and sanitize.
	 *
	 * @param string            $html     Block markup from the service.
	 * @param array<string,int> $resolved asset id => attachment id (0 when the download failed).
	 * @return string
	 */
	public static function finalize_content( $html, array $resolved ) {
		foreach ( $resolved as $asset_id => $attachment_id ) {
			$token = 'abai-image://' . $asset_id;
			if ( $attachment_id > 0 ) {
				$url  = wp_get_attachment_image_url( $attachment_id, 'large' );
				$html = str_replace( $token, $url ? $url : '', $html );
			} else {
				$html = self::remove_image_block( $html, $token );
			}
		}
		// Anything still carrying a placeholder (an asset we were never given) is removed too.
		$html = (string) preg_replace( '#<!-- wp:image[^>]*-->\s*<figure[^>]*>\s*<img[^>]*abai-image://[^>]*>\s*</figure>\s*<!-- /wp:image -->#s', '', $html );

		// Sanitize, keep only plain content blocks, and neutralise shortcodes from the service. This runs before
		// Monetize::apply() so the plugin's own AdSense shortcodes are added afterwards and still render.
		$html = self::neutralise_shortcodes( self::filter_blocks( wp_kses_post( $html ) ) );

		// Affiliate links and AdSense units the site owner set up (a no-op until they do), then sanitize everything.
		return wp_kses_post( Monetize::apply( $html ) );
	}

	/**
	 * Drop every block that is not plain content (embeds, widgets, shortcodes, third-party blocks, ...).
	 *
	 * @param string $html Block markup.
	 * @return string
	 */
	public static function filter_blocks( $html ) {
		return serialize_blocks( self::filter_block_list( parse_blocks( $html ) ) );
	}

	/**
	 * Recursive helper for filter_blocks(): removes disallowed blocks and keeps innerContent in step.
	 *
	 * @param array $blocks Parsed blocks.
	 * @return array
	 */
	private static function filter_block_list( array $blocks ) {
		$kept = array();
		foreach ( $blocks as $block ) {
			if ( null !== $block['blockName'] && ! in_array( $block['blockName'], self::ALLOWED_BLOCKS, true ) ) {
				continue;
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				$inner_blocks  = array();
				$inner_content = array();
				$child         = 0;
				foreach ( $block['innerContent'] as $chunk ) {
					if ( null !== $chunk ) {
						$inner_content[] = $chunk;
						continue;
					}
					$filtered = isset( $block['innerBlocks'][ $child ] ) ? self::filter_block_list( array( $block['innerBlocks'][ $child ] ) ) : array();
					++$child;
					if ( ! empty( $filtered ) ) {
						$inner_blocks[]  = $filtered[0];
						$inner_content[] = null;
					}
				}
				$block['innerBlocks']  = $inner_blocks;
				$block['innerContent'] = $inner_content;
			}
			$kept[] = $block;
		}
		return $kept;
	}

	/**
	 * Stop shortcodes in delivered text from running: '[' becomes '&#91;' everywhere except inside block
	 * comment delimiters (whose JSON attributes may legitimately contain brackets).
	 *
	 * @param string $html Block markup.
	 * @return string
	 */
	public static function neutralise_shortcodes( $html ) {
		$parts = preg_split( '#(<!--\s*/?wp:.*?-->)#s', (string) $html, -1, PREG_SPLIT_DELIM_CAPTURE );
		foreach ( (array) $parts as $i => $part ) {
			if ( 1 === $i % 2 ) {
				continue; // A block delimiter.
			}
			$parts[ $i ] = str_replace( '[', '&#91;', $part );
		}
		return implode( '', (array) $parts );
	}

	/**
	 * Remove the image block that references a placeholder.
	 *
	 * @param string $html  Markup.
	 * @param string $token Placeholder token.
	 * @return string
	 */
	private static function remove_image_block( $html, $token ) {
		$pattern = '#<!-- wp:image[^>]*-->\s*<figure[^>]*>\s*<img[^>]*' . preg_quote( $token, '#' ) . '[^>]*>\s*</figure>\s*<!-- /wp:image -->#s';
		return (string) preg_replace( $pattern, '', $html );
	}

	/**
	 * Only download from the service's own host. The payload is signed, but a defence in depth check
	 * means a compromised payload can never make this site fetch an arbitrary URL.
	 *
	 * @param string $url URL.
	 * @return bool
	 */
	public static function is_trusted_asset_url( $url ) {
		$parts = wp_parse_url( $url );
		$api   = wp_parse_url( Options::api_url() );
		if ( empty( $parts['host'] ) || empty( $api['host'] ) || empty( $parts['scheme'] ) ) {
			return false;
		}
		if ( ! in_array( $parts['scheme'], array( 'http', 'https' ), true ) ) {
			return false;
		}
		if ( 'http' === $parts['scheme'] && ( empty( $api['scheme'] ) || 'http' !== $api['scheme'] ) ) {
			return false; // Never downgrade to http when the service is https.
		}
		return strtolower( $parts['host'] ) === strtolower( $api['host'] );
	}

	/**
	 * Download an image into the Media Library.
	 *
	 * @param array  $asset    Asset from the payload.
	 * @param int    $post_id  Parent post.
	 * @param string $basename File name without extension.
	 * @return int|WP_Error Attachment id.
	 */
	private static function sideload( array $asset, $post_id, $basename ) {
		$url = isset( $asset['url'] ) ? esc_url_raw( (string) $asset['url'] ) : '';
		if ( '' === $url || ! self::is_trusted_asset_url( $url ) ) {
			return new WP_Error( 'abai_untrusted_asset', __( 'Image URL is not allowed.', 'oyen-writer' ) );
		}

		if ( ! function_exists( 'download_url' ) ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
		}
		if ( ! function_exists( 'media_handle_sideload' ) ) {
			require_once ABSPATH . 'wp-admin/includes/media.php';
		}
		if ( ! function_exists( 'wp_generate_attachment_metadata' ) ) {
			require_once ABSPATH . 'wp-admin/includes/image.php';
		}

		$tmp = download_url( $url, 30 );
		if ( is_wp_error( $tmp ) ) {
			return $tmp;
		}
		if ( (int) filesize( $tmp ) > 10 * MB_IN_BYTES ) {
			wp_delete_file( $tmp );
			return new WP_Error( 'abai_image_too_large', __( 'The image is larger than 10 MB.', 'oyen-writer' ) );
		}

		$mime       = wp_get_image_mime( $tmp );
		$extensions = array(
			'image/jpeg' => 'jpg',
			'image/png'  => 'png',
			'image/webp' => 'webp',
		);
		if ( ! $mime || ! isset( $extensions[ $mime ] ) ) {
			wp_delete_file( $tmp );
			return new WP_Error( 'abai_bad_image', __( 'The downloaded file is not a supported image.', 'oyen-writer' ) );
		}

		$alt = isset( $asset['alt'] ) ? sanitize_text_field( (string) $asset['alt'] ) : '';
		$id  = media_handle_sideload(
			array(
				'name'     => $basename . '.' . $extensions[ $mime ],
				'tmp_name' => $tmp,
			),
			$post_id,
			$alt
		);
		if ( is_wp_error( $id ) ) {
			wp_delete_file( $tmp );
			return $id;
		}
		update_post_meta( $id, '_wp_attachment_image_alt', $alt );
		return (int) $id;
	}
}

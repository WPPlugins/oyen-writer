<?php
/**
 * SEO metadata: writes into the active SEO plugin, or outputs its own for the posts we create.
 *
 * @package Abai
 */

namespace Abai;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * SEO integration (Yoast SEO, Rank Math, All in One SEO, SEOPress, or our own fallback).
 */
final class Seo {

	/**
	 * Front-end hooks for the fallback output.
	 *
	 * @return void
	 */
	public static function init() {
		add_filter( 'pre_get_document_title', array( __CLASS__, 'document_title' ) );
		add_action( 'wp_head', array( __CLASS__, 'print_head' ), 1 );
	}

	/**
	 * Which SEO plugin is active, if any.
	 *
	 * @return string 'yoast' | 'rankmath' | 'aioseo' | 'seopress' | ''
	 */
	public static function active_plugin() {
		if ( defined( 'WPSEO_VERSION' ) ) {
			return 'yoast';
		}
		if ( defined( 'RANK_MATH_VERSION' ) ) {
			return 'rankmath';
		}
		if ( defined( 'AIOSEO_VERSION' ) ) {
			return 'aioseo';
		}
		if ( defined( 'SEOPRESS_VERSION' ) ) {
			return 'seopress';
		}
		return '';
	}

	/**
	 * Store the SEO fields for a post.
	 *
	 * @param int   $post_id Post id.
	 * @param array $seo     {seo_title, meta_description, focus_keyword, json_ld}.
	 * @return void
	 */
	public static function apply( $post_id, array $seo ) {
		$title = isset( $seo['seo_title'] ) ? sanitize_text_field( (string) $seo['seo_title'] ) : '';
		$desc  = isset( $seo['meta_description'] ) ? sanitize_text_field( (string) $seo['meta_description'] ) : '';
		$focus = isset( $seo['focus_keyword'] ) ? sanitize_text_field( (string) $seo['focus_keyword'] ) : '';

		// Always keep our own copy: it powers the fallback output and survives switching SEO plugins.
		update_post_meta( $post_id, '_abai_seo_title', $title );
		update_post_meta( $post_id, '_abai_meta_description', $desc );
		if ( ! empty( $seo['json_ld'] ) && is_array( $seo['json_ld'] ) ) {
			update_post_meta( $post_id, '_abai_jsonld', wp_slash( (string) wp_json_encode( $seo['json_ld'] ) ) );
		}

		switch ( self::active_plugin() ) {
			case 'yoast':
				update_post_meta( $post_id, '_yoast_wpseo_title', $title );
				update_post_meta( $post_id, '_yoast_wpseo_metadesc', $desc );
				update_post_meta( $post_id, '_yoast_wpseo_focuskw', $focus );
				break;
			case 'rankmath':
				update_post_meta( $post_id, 'rank_math_title', $title );
				update_post_meta( $post_id, 'rank_math_description', $desc );
				update_post_meta( $post_id, 'rank_math_focus_keyword', $focus );
				break;
			case 'seopress':
				update_post_meta( $post_id, '_seopress_titles_title', $title );
				update_post_meta( $post_id, '_seopress_titles_desc', $desc );
				update_post_meta( $post_id, '_seopress_analysis_target_kw', $focus );
				break;
			case 'aioseo':
				self::apply_aioseo( $post_id, $title, $desc, $focus );
				break;
		}
	}

	/**
	 * All in One SEO 4 keeps its data in its own table; use its model when present.
	 *
	 * @param int    $post_id Post id.
	 * @param string $title   SEO title.
	 * @param string $desc    Meta description.
	 * @param string $focus   Focus keyphrase.
	 * @return void
	 */
	private static function apply_aioseo( $post_id, $title, $desc, $focus ) {
		$model = '\\AIOSEO\\Plugin\\Common\\Models\\Post';
		if ( class_exists( $model ) && method_exists( $model, 'savePost' ) ) {
			$model::savePost(
				$post_id,
				array(
					'title'       => $title,
					'description' => $desc,
					'keyphrases'  => (object) array( 'focus' => (object) array( 'keyphrase' => $focus ) ),
				)
			);
			return;
		}
		update_post_meta( $post_id, '_aioseo_title', $title );
		update_post_meta( $post_id, '_aioseo_description', $desc );
	}

	/**
	 * Whether the current request is a single post we created, with no SEO plugin handling it.
	 *
	 * @return int Post id, or 0.
	 */
	private static function own_post_id() {
		if ( '' !== self::active_plugin() || ! is_singular( 'post' ) ) {
			return 0;
		}
		$id = (int) get_queried_object_id();
		return $id && get_post_meta( $id, Delivery::META_GENERATED, true ) ? $id : 0;
	}

	/**
	 * Document title for our posts.
	 *
	 * @param string $title Current title.
	 * @return string
	 */
	public static function document_title( $title ) {
		$id = self::own_post_id();
		if ( $id ) {
			$custom = (string) get_post_meta( $id, '_abai_seo_title', true );
			if ( '' !== $custom ) {
				return esc_html( $custom );
			}
		}
		return $title;
	}

	/**
	 * Meta description and JSON-LD for our posts (only when no SEO plugin is active).
	 *
	 * @return void
	 */
	public static function print_head() {
		$id = self::own_post_id();
		if ( ! $id ) {
			return;
		}
		$desc = (string) get_post_meta( $id, '_abai_meta_description', true );
		if ( '' !== $desc ) {
			echo '<meta name="description" content="' . esc_attr( $desc ) . '" />' . "\n";
		}

		$raw = (string) get_post_meta( $id, '_abai_jsonld', true );
		$ld  = '' === $raw ? null : json_decode( $raw, true );
		if ( ! is_array( $ld ) || empty( $ld['@graph'] ) || ! is_array( $ld['@graph'] ) ) {
			return;
		}
		foreach ( $ld['@graph'] as $i => $node ) {
			if ( isset( $node['@type'] ) && 'Article' === $node['@type'] ) {
				$node['url']              = get_permalink( $id );
				$node['mainEntityOfPage'] = get_permalink( $id );
				$node['datePublished']    = get_the_date( 'c', $id );
				$node['dateModified']     = get_the_modified_date( 'c', $id );
				$node['author']           = array(
					'@type' => 'Person',
					'name'  => get_the_author_meta( 'display_name', (int) get_post_field( 'post_author', $id ) ),
				);
				$thumb                    = get_the_post_thumbnail_url( $id, 'large' );
				if ( $thumb ) {
					$node['image'] = $thumb;
				}
				$ld['@graph'][ $i ] = $node;
			}
		}
		wp_print_inline_script_tag(
			(string) wp_json_encode( $ld, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP ),
			array( 'type' => 'application/ld+json' )
		);
	}
}

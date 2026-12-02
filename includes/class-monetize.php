<?php
/**
 * Affiliate links and ad slots for the articles this plugin delivers.
 *
 * Everything here is opt-in and supplied by the site owner: nothing is added until an administrator saves links or
 * AdSense IDs, only articles delivered by this plugin are touched, and existing posts are never changed.
 *
 * - Affiliate links: when an article is delivered, the first mention of each phrase the owner listed becomes a link
 *   to the owner's URL, marked rel="sponsored nofollow", up to a cap per article, with an optional disclosure line.
 * - AdSense (0.2.0, per campaign): only the publisher ID and ad unit IDs are accepted and checked against strict patterns.
 *   The ad markup is built here when the post is viewed. There is no field for ad code or any other script.
 *
 * @package Abai
 */

namespace Abai;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Monetization settings and the transforms that apply them.
 */
final class Monetize {

	const OPTION = 'abai_monetize';

	const MAX_LINKS    = 30;
	const MAX_SLOTS    = 5;
	const MAX_PER_POST = 10;
	const PLACEMENTS   = array( 'after_intro', 'middle', 'end', 'after_paragraph' );
	const DEFAULT_NOTE = 'This article contains affiliate links. If you buy through them, we may earn a commission at no extra cost to you.';

	/**
	 * Register the front-end shortcode.
	 *
	 * @return void
	 */
	public static function init() {
		add_shortcode( 'oyen_writer_adsense', array( __CLASS__, 'adsense_shortcode' ) );
		// Legacy name kept for backward compatibility with earlier versions (articles delivered by 0.2.x use it).
		add_shortcode( 'autowriter_adsense', array( __CLASS__, 'adsense_shortcode' ) );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue_adsense' ) );
	}

	/**
	 * Place the campaign's AdSense units (0.2.0). Only the publisher and unit IDs travel: the ad markup is built here,
	 * when the post is viewed, so the service can never put script into a post.
	 *
	 * @param string $html    Block markup.
	 * @param array  $adsense Array with client and slots (slot_id, placement, paragraph).
	 * @return string
	 */
	public static function add_adsense_slots( $html, array $adsense ) {
		$client = isset( $adsense['client'] ) ? (string) $adsense['client'] : '';
		if ( ! preg_match( '/^ca-pub-\d{10,20}$/', $client ) || empty( $adsense['slots'] ) || ! is_array( $adsense['slots'] ) ) {
			return $html;
		}
		$slots = array();
		foreach ( array_slice( $adsense['slots'], 0, self::MAX_SLOTS ) as $s ) {
			if ( ! is_array( $s ) || empty( $s['slot_id'] ) || ! preg_match( '/^\d{5,20}$/', (string) $s['slot_id'] ) ) {
				continue;
			}
			$slots[] = array(
				'placement' => isset( $s['placement'] ) && in_array( $s['placement'], self::PLACEMENTS, true ) ? (string) $s['placement'] : 'middle',
				'paragraph' => isset( $s['paragraph'] ) ? max( 1, min( 40, (int) $s['paragraph'] ) ) : 3,
				'code'      => '[oyen_writer_adsense client="' . $client . '" slot="' . (string) $s['slot_id'] . '"]',
			);
		}
		return self::insert_slots( $html, $slots );
	}

	/**
	 * One responsive AdSense unit, from [oyen_writer_adsense client="ca-pub-..." slot="123"], only in posts this plugin delivered.
	 *
	 * @param array $atts Attributes.
	 * @return string
	 */
	public static function adsense_shortcode( $atts ) {
		$post_id = (int) get_the_ID();
		if ( ! $post_id || ! get_post_meta( $post_id, Delivery::META_GENERATED, true ) ) {
			return '';
		}
		$atts = shortcode_atts(
			array(
				'client' => '',
				'slot'   => '',
			),
			(array) $atts,
			'oyen_writer_adsense'
		);
		if ( ! preg_match( '/^ca-pub-\d{10,20}$/', (string) $atts['client'] ) || ! preg_match( '/^\d{5,20}$/', (string) $atts['slot'] ) ) {
			return '';
		}
		return '<div class="abai-ad abai-adsense"><ins class="adsbygoogle" style="display:block" data-ad-client="' . esc_attr( $atts['client'] ) . '" data-ad-slot="' . esc_attr( $atts['slot'] ) . '" data-ad-format="auto" data-full-width-responsive="true"></ins></div>'
			. wp_get_inline_script_tag( '(adsbygoogle=window.adsbygoogle||[]).push({});' );
	}

	/**
	 * Load Google's AdSense library on single posts this plugin delivered that carry an AdSense unit.
	 *
	 * @return void
	 */
	public static function enqueue_adsense() {
		if ( ! is_singular( 'post' ) ) {
			return;
		}
		$post = get_post();
		if ( ! $post || ! get_post_meta( $post->ID, Delivery::META_GENERATED, true ) ) {
			return;
		}
		if ( ! preg_match( '/\[(?:oyen_writer|autowriter)_adsense client="(ca-pub-\d{10,20})"/', (string) $post->post_content, $found ) ) {
			return;
		}
		// Google serves the current version of its own loader, so there is no version to pin.
		wp_enqueue_script( 'abai-adsense', 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' . rawurlencode( $found[1] ), array(), null, array( 'strategy' => 'async' ) ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion
		add_filter(
			'script_loader_tag',
			static function ( $tag, $handle ) {
				return 'abai-adsense' === $handle ? str_replace( ' src=', ' crossorigin="anonymous" src=', $tag ) : $tag;
			},
			10,
			2
		);
	}

	/**
	 * Current settings with defaults filled in.
	 *
	 * @return array
	 */
	public static function get() {
		$saved = get_option( self::OPTION, array() );
		$saved = is_array( $saved ) ? $saved : array();
		return array(
			'affiliates'         => isset( $saved['affiliates'] ) && is_array( $saved['affiliates'] ) ? array_values( $saved['affiliates'] ) : array(),
			'max_links'          => isset( $saved['max_links'] ) ? max( 1, min( self::MAX_PER_POST, (int) $saved['max_links'] ) ) : 3,
			'disclosure_enabled' => isset( $saved['disclosure_enabled'] ) ? (bool) $saved['disclosure_enabled'] : true,
			'disclosure_text'    => isset( $saved['disclosure_text'] ) && '' !== $saved['disclosure_text'] ? (string) $saved['disclosure_text'] : self::DEFAULT_NOTE,
		);
	}

	/**
	 * Validate and store settings from the admin screen.
	 *
	 * @param array $in Raw input.
	 * @return array The saved settings.
	 */
	public static function save( array $in ) {
		$affiliates = array();
		$seen       = array();
		foreach ( isset( $in['affiliates'] ) && is_array( $in['affiliates'] ) ? $in['affiliates'] : array() as $row ) {
			if ( ! is_array( $row ) || count( $affiliates ) >= self::MAX_LINKS ) {
				continue;
			}
			$keyword = isset( $row['keyword'] ) ? trim( sanitize_text_field( (string) $row['keyword'] ) ) : '';
			$url     = isset( $row['url'] ) ? esc_url_raw( trim( (string) $row['url'] ), array( 'https', 'http' ) ) : '';
			$len     = function_exists( 'mb_strlen' ) ? mb_strlen( $keyword ) : strlen( $keyword );
			if ( $len < 2 || $len > 80 || '' === $url || isset( $seen[ strtolower( $keyword ) ] ) ) {
				continue;
			}
			$seen[ strtolower( $keyword ) ] = true;
			$affiliates[]                   = array(
				'keyword' => $keyword,
				'url'     => $url,
			);
		}

		$clean = array(
			'affiliates'         => $affiliates,
			'max_links'          => isset( $in['max_links'] ) ? max( 1, min( self::MAX_PER_POST, (int) $in['max_links'] ) ) : 3,
			'disclosure_enabled' => ! empty( $in['disclosure_enabled'] ),
			'disclosure_text'    => isset( $in['disclosure_text'] ) ? sanitize_text_field( (string) $in['disclosure_text'] ) : self::DEFAULT_NOTE,
		);
		update_option( self::OPTION, $clean, false );
		return self::get();
	}

	/**
	 * Apply the owner's settings to a delivered article (block markup).
	 *
	 * @param string $html Article content.
	 * @return string
	 */
	public static function apply( $html ) {
		$settings = self::get();
		$html     = (string) $html;
		// Phrase links from this screen, unless the article already carries its campaign's own product links (0.2.0),
		// which come with their own disclosure: never two disclosures or a pile of links.
		if ( ! empty( $settings['affiliates'] ) && false === strpos( $html, 'abai-disclosure' ) ) {
			$html = self::add_affiliate_links( $html, $settings );
		}
		return $html;
	}

	/**
	 * Link the first mention of each phrase, outside headings and existing links.
	 *
	 * @param string $html     Block markup.
	 * @param array  $settings Settings.
	 * @return string
	 */
	public static function add_affiliate_links( $html, array $settings ) {
		$remaining = (int) $settings['max_links'];
		$todo      = $settings['affiliates'];
		$linked    = 0;
		$count     = 0;

		$html = (string) preg_replace_callback(
			'#(<!-- wp:paragraph[^>]*-->\s*<p[^>]*>)(.*?)(</p>)#s',
			function ( $m ) use ( &$todo, &$remaining, &$linked, &$count ) {
				++$count;
				// Leave the opening paragraph alone: links belong in the body, not the first sentence.
				if ( 1 === $count || $remaining <= 0 || empty( $todo ) ) {
					return $m[0];
				}
				$inner = $m[2];
				foreach ( $todo as $i => $row ) {
					if ( $remaining <= 0 ) {
						break;
					}
					$replaced = self::link_first_match( $inner, $row['keyword'], $row['url'] );
					if ( null !== $replaced ) {
						$inner = $replaced;
						unset( $todo[ $i ] );
						--$remaining;
						++$linked;
					}
				}
				return $m[1] . $inner . $m[3];
			},
			$html
		);

		if ( $linked > 0 && ! empty( $settings['disclosure_enabled'] ) && '' !== trim( (string) $settings['disclosure_text'] ) ) {
			$note = '<!-- wp:paragraph {"className":"abai-disclosure"} --><p class="abai-disclosure"><em>' . esc_html( (string) $settings['disclosure_text'] ) . '</em></p><!-- /wp:paragraph -->';
			$html = $note . "\n" . $html;
		}
		return $html;
	}

	/**
	 * Turn the first whole-word match of a phrase, outside tags and links, into an affiliate link.
	 *
	 * @param string $inner   Inner HTML of one paragraph.
	 * @param string $keyword Phrase.
	 * @param string $url     Destination.
	 * @return string|null New inner HTML, or null when there is no match.
	 */
	private static function link_first_match( $inner, $keyword, $url ) {
		$parts   = preg_split( '/(<[^>]+>)/', $inner, -1, PREG_SPLIT_DELIM_CAPTURE );
		$in_link = 0;
		$pattern = '/(?<![\p{L}\p{N}])' . preg_quote( $keyword, '/' ) . '(?![\p{L}\p{N}])/iu';
		foreach ( (array) $parts as $idx => $part ) {
			if ( '' !== $part && '<' === $part[0] ) {
				if ( preg_match( '/^<a[\s>]/i', $part ) ) {
					++$in_link;
				} elseif ( preg_match( '/^<\/a>/i', $part ) ) {
					$in_link = max( 0, $in_link - 1 );
				}
				continue;
			}
			if ( $in_link > 0 ) {
				continue;
			}
			if ( preg_match( $pattern, $part, $found, PREG_OFFSET_CAPTURE ) ) {
				$link          = '<a href="' . esc_url( $url ) . '" rel="sponsored nofollow noopener" target="_blank">' . $found[0][0] . '</a>';
				$parts[ $idx ] = substr( $part, 0, $found[0][1] ) . $link . substr( $part, $found[0][1] + strlen( $found[0][0] ) );
				return implode( '', $parts );
			}
		}
		return null;
	}

	/**
	 * Insert a shortcode block for each slot at its placement. Each slot's 'code' is the shortcode to insert.
	 *
	 * @param string $html  Block markup.
	 * @param array  $slots Slots with placement, paragraph and code.
	 * @return string
	 */
	private static function insert_slots( $html, array $slots ) {
		// End offsets of every paragraph block, in order.
		preg_match_all( '#<!-- wp:paragraph[^>]*-->.*?<!-- /wp:paragraph -->#s', $html, $found, PREG_OFFSET_CAPTURE );
		$ends = array();
		foreach ( $found[0] as $block ) {
			$ends[] = $block[1] + strlen( $block[0] );
		}
		$total   = count( $ends );
		$inserts = array();
		foreach ( $slots as $slot ) {
			$code = '<!-- wp:shortcode -->' . $slot['code'] . '<!-- /wp:shortcode -->';
			switch ( $slot['placement'] ) {
				case 'after_intro':
					$at = $total > 0 ? $ends[0] : strlen( $html );
					break;
				case 'after_paragraph':
					$n  = max( 1, (int) $slot['paragraph'] );
					$at = $total > 0 ? $ends[ min( $n, $total ) - 1 ] : strlen( $html );
					break;
				case 'end':
					$at = strlen( $html );
					break;
				default: // middle.
					$at = $total > 0 ? $ends[ (int) floor( ( $total - 1 ) / 2 ) ] : strlen( $html );
			}
			$inserts[] = array( $at, $code );
		}
		// Insert from the end so earlier offsets stay valid.
		usort(
			$inserts,
			static function ( $a, $b ) {
				return $b[0] <=> $a[0];
			}
		);
		foreach ( $inserts as $ins ) {
			$html = substr( $html, 0, $ins[0] ) . "\n" . $ins[1] . "\n" . substr( $html, $ins[0] );
		}
		return $html;
	}
}

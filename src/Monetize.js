/**
 * Site-wide phrase links (Articles tab, Phrase links). Each campaign has its own Amazon links, product links and AdSense units
 * (publisher and ad unit IDs only); this screen keeps the simple "phrase becomes a link" rules for every article.
 * There is no field for ad code or any other script: the plugin never stores or runs code typed by the user.
 * Everything is opt-in and stored on this site only. Articles that already exist are never changed.
 */
import { useEffect, useState } from '@wordpress/element';
import { Button, Card, CardBody, Notice, TextControl, ToggleControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { api, errorMessage } from './api';
import { ErrorNotice, Loading } from './common';

const MAX_LINKS = 30;

export default function Monetize( { siteWide } ) {
	const [ data, setData ] = useState( null );
	const [ error, setError ] = useState( '' );
	const [ saving, setSaving ] = useState( false );
	const [ saved, setSaved ] = useState( false );

	useEffect( () => {
		api.get( '/monetize' ).then( setData ).catch( ( e ) => setError( errorMessage( e ) ) );
	}, [] );

	if ( ! data ) {
		return error ? <ErrorNotice message={ error } /> : <Loading />;
	}

	const patch = ( p ) => {
		setSaved( false );
		setData( ( d ) => ( { ...d, ...p } ) );
	};
	const setLink = ( i, p ) => patch( { affiliates: data.affiliates.map( ( r, n ) => ( n === i ? { ...r, ...p } : r ) ) } );

	const save = async () => {
		setSaving( true );
		setError( '' );
		try {
			setData( await api.put( '/monetize', data ) );
			setSaved( true );
		} catch ( e ) {
			setError( errorMessage( e ) );
		}
		setSaving( false );
	};

	return (
		<Card className={ siteWide ? 'abai-sitewide' : '' }>
			<CardBody className="abai-settings">
				{ siteWide && (
					<>
						<h2 className="abai-h">{ __( 'Phrase links for every article', 'oyen-writer' ) }</h2>
						<p className="description">
							{ __( 'Amazon links, your product links and AdSense are set per campaign (Campaigns → a campaign → Monetize). Use this section for simple phrase links that apply to every article.', 'oyen-writer' ) }
						</p>
					</>
				) }
				<ErrorNotice message={ error } onDismiss={ () => setError( '' ) } />
				{ saved && (
					<Notice status="success" isDismissible={ false }>
						{ __( 'Saved. This applies to articles delivered from now on; articles already on your site are not changed.', 'oyen-writer' ) }
					</Notice>
				) }

				<h2 className="abai-h">{ __( 'Phrase links', 'oyen-writer' ) }</h2>
				<p className="description">
					{ __( 'Add a phrase and the link it should point to. In each new article, the first mention of the phrase becomes your link, marked as sponsored. We never add links you did not enter.', 'oyen-writer' ) }
				</p>
				{ data.affiliates.map( ( row, i ) => (
					<div className="abai-row" key={ i }>
						<TextControl label={ i === 0 ? __( 'Phrase in the article', 'oyen-writer' ) : undefined } value={ row.keyword } onChange={ ( v ) => setLink( i, { keyword: v } ) } placeholder={ __( 'for example: espresso machine', 'oyen-writer' ) } __nextHasNoMarginBottom />
						<TextControl label={ i === 0 ? __( 'Your affiliate link', 'oyen-writer' ) : undefined } type="url" value={ row.url } onChange={ ( v ) => setLink( i, { url: v } ) } placeholder="https://" __nextHasNoMarginBottom />
						<Button variant="tertiary" isDestructive onClick={ () => patch( { affiliates: data.affiliates.filter( ( _, n ) => n !== i ) } ) }>
							{ __( 'Remove', 'oyen-writer' ) }
						</Button>
					</div>
				) ) }
				{ data.affiliates.length < MAX_LINKS && (
					<p>
						<Button variant="secondary" onClick={ () => patch( { affiliates: [ ...data.affiliates, { keyword: '', url: '' } ] } ) }>
							{ __( 'Add a link', 'oyen-writer' ) }
						</Button>
					</p>
				) }
				{ data.affiliates.length > 0 && (
					<>
						<TextControl
							label={ __( 'Most links in one article', 'oyen-writer' ) }
							type="number"
							min={ 1 }
							max={ 10 }
							value={ data.max_links }
							onChange={ ( v ) => patch( { max_links: Number( v ) || 1 } ) }
							help={ __( 'Keeping this low makes articles read naturally.', 'oyen-writer' ) }
							__nextHasNoMarginBottom
						/>
						<ToggleControl
							label={ __( 'Add a disclosure line when an article has affiliate links', 'oyen-writer' ) }
							help={ __( 'Many countries and affiliate programs require you to tell readers. Recommended.', 'oyen-writer' ) }
							checked={ !! data.disclosure_enabled }
							onChange={ ( v ) => patch( { disclosure_enabled: v } ) }
							__nextHasNoMarginBottom
						/>
						{ data.disclosure_enabled && <TextControl label={ __( 'Disclosure text', 'oyen-writer' ) } value={ data.disclosure_text } onChange={ ( v ) => patch( { disclosure_text: v } ) } __nextHasNoMarginBottom /> }
					</>
				) }

				<p>
					<Button variant="primary" isBusy={ saving } disabled={ saving } onClick={ save }>
						{ __( 'Save', 'oyen-writer' ) }
					</Button>
				</p>
			</CardBody>
		</Card>
	);
}

/**
 * Onboarding step: "Here are article ideas for your blog. Pick the ones you like."
 * The ideas come from the service, nothing is saved until the owner picks, and if ideas are unavailable
 * the step quietly lets them continue (we choose for them).
 */
import { useEffect, useState } from '@wordpress/element';
import { Button, CheckboxControl } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { api, errorMessage } from './api';
import { ErrorNotice, Loading } from './common';

const TYPE_LABELS = {
	how_to: __( 'How-to', 'oyen-writer' ),
	guide: __( 'Guide', 'oyen-writer' ),
	listicle: __( 'List', 'oyen-writer' ),
	comparison: __( 'Comparison', 'oyen-writer' ),
	review: __( 'Buyer’s checklist', 'oyen-writer' ),
	explainer: __( 'Explainer', 'oyen-writer' ),
};

export default function IdeasStep( { onNext, onBack, freeUsed = false } ) {
	const [ ideas, setIdeas ] = useState( null );
	const [ picked, setPicked ] = useState( [] );
	const [ error, setError ] = useState( '' );
	const [ failed, setFailed ] = useState( false );
	const [ busy, setBusy ] = useState( false );

	const load = async () => {
		setIdeas( null );
		setError( '' );
		setFailed( false );
		try {
			const r = await api.post( '/topic-ideas' );
			setIdeas( r.ideas );
			setPicked( r.ideas.slice( 0, 3 ).map( ( _, i ) => i ) ); // the best three are pre-selected
		} catch ( e ) {
			setError( errorMessage( e ) );
			setFailed( true );
			setIdeas( [] );
		}
	};
	useEffect( () => {
		load();
	}, [] );

	const toggle = ( i ) => setPicked( ( p ) => ( p.includes( i ) ? p.filter( ( x ) => x !== i ) : [ ...p, i ] ) );

	const use = async () => {
		setBusy( true );
		setError( '' );
		try {
			const chosen = [ ...picked ]
				.sort( ( a, b ) => a - b )
				.map( ( i ) => ( { title: ideas[ i ].title, primary_keyword: ideas[ i ].primary_keyword, article_type: ideas[ i ].article_type } ) );
			await api.post( '/topics/bulk', { topics: chosen } );
			onNext();
		} catch ( e ) {
			setError( errorMessage( e ) );
			setBusy( false );
		}
	};

	return (
		<>
			<h2 className="abai-step-title" tabIndex="-1">{ __( 'Pick your first articles', 'oyen-writer' ) }</h2>
			<p>{ freeUsed ? __( 'We came up with ideas for your blog. Tick the ones you like and they are lined up for autopilot. You can change everything later.', 'oyen-writer' ) : __( 'We came up with ideas for your blog. Tick the ones you like: the first one becomes your free article, and the rest are lined up next. You can change everything later.', 'oyen-writer' ) }</p>
			<ErrorNotice message={ failed ? '' : error } onDismiss={ () => setError( '' ) } />
			{ ideas === null && <Loading label={ __( 'Thinking up ideas for your blog…', 'oyen-writer' ) } /> }
			{ failed && (
				<p>
					{ __( 'We could not load ideas just now. No problem: we will choose the best first article for you.', 'oyen-writer' ) }{ ' ' }
					<Button variant="link" onClick={ load }>{ __( 'Try again', 'oyen-writer' ) }</Button>
				</p>
			) }
			{ ideas && ideas.length > 0 && (
				<ul className="abai-ideas">
					{ ideas.map( ( idea, i ) => (
						<li key={ idea.title } className={ picked.includes( i ) ? 'is-picked' : '' }>
							<CheckboxControl
								label={ idea.title }
								checked={ picked.includes( i ) }
								onChange={ () => toggle( i ) }
								help={ TYPE_LABELS[ idea.article_type ] || '' }
								__nextHasNoMarginBottom
							/>
						</li>
					) ) }
				</ul>
			) }
			<p>
				<Button variant="tertiary" onClick={ onBack }>{ __( 'Back', 'oyen-writer' ) }</Button>{ ' ' }
				{ ideas && ideas.length > 0 && (
					<>
						<Button variant="primary" onClick={ use } isBusy={ busy } disabled={ busy || picked.length === 0 }>
							{ freeUsed ? sprintf( /* translators: %d: number of ideas picked */ _n( 'Use %d idea', 'Use %d ideas', picked.length, 'oyen-writer' ), picked.length ) : sprintf( /* translators: %d: number of ideas picked */ _n( 'Use %d idea and write my free article', 'Use %d ideas and write my free article', picked.length, 'oyen-writer' ), picked.length ) }
						</Button>{ ' ' }
						<Button variant="tertiary" onClick={ load } disabled={ busy }>{ __( 'Show different ideas', 'oyen-writer' ) }</Button>{ ' ' }
					</>
				) }
				{ ( failed || ( ideas && ideas.length > 0 ) ) && (
					<Button variant={ failed ? 'primary' : 'tertiary' } onClick={ onNext } disabled={ busy }>
						{ failed ? __( 'Continue', 'oyen-writer' ) : __( 'Skip, choose for me', 'oyen-writer' ) }
					</Button>
				) }
			</p>
		</>
	);
}

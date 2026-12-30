export function createSellerScope(p) {
    return () => { const session = p.session(), state = p.state; return session && !session.recovery && state.role === 'admin' && state.data.role === 'admin' && state.data.email ? JSON.stringify([p.generation(), p.subject(session.access_token), state.data.email, state.role]) : null; };
}

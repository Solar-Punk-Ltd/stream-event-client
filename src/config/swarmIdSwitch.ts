/**
 * Whether this build offers Swarm ID. Off, it is off on every deployment, whatever its config.json names: the page
 * offers no sign-in, opens no Swarm ID frame and never loads the Swarm ID library, nobody pays for their messages with
 * a stamp of their own, and a message sent signed in with Swarm ID shows as a guest's. The image's start-up script,
 * deploy/nginx/40-gateway-and-policy.sh, has the same switch for the page's policy, and test/image.test.ts checks
 * that the two agree.
 */
export const SWARM_ID_ON: boolean = false;

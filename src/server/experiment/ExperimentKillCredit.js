/**
 * Kill credit: +1 point to whoever's trail, wall or bullet killed you (your own trail gives nothing).
 *
 * @param {ExperimentManager} manager
 */
function ExperimentKillCredit(manager)
{
    Experiment.call(this, manager);
}

ExperimentKillCredit.prototype = Object.create(Experiment.prototype);
ExperimentKillCredit.prototype.constructor = ExperimentKillCredit;

ExperimentKillCredit.prototype.name = 'killcredit';

/**
 * Points per kill
 *
 * @type {Number}
 */
ExperimentKillCredit.prototype.points = 1;

/**
 * A curve died
 *
 * @param {Avatar} victim
 * @param {Avatar|null} killer
 * @param {String|null} reason
 */
ExperimentKillCredit.prototype.onKill = function(victim, killer, reason)
{
    // Revenge riders already score their own kills
    if (!killer || killer === victim || reason === 'revenge' || !killer.player) { return; }

    killer.addScore(this.points);
    this.emit({type: 'credit', avatar: killer.id, victim: victim.id, points: this.points});
};

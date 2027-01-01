package be.recoveryheroes.app.car

import androidx.car.app.CarContext
import androidx.car.app.CarToast
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.ActionStrip
import androidx.car.app.model.Pane
import androidx.car.app.model.PaneTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import be.recoveryheroes.app.Call
import be.recoveryheroes.app.CallModel
import be.recoveryheroes.app.Helpers
import be.recoveryheroes.app.Http
import be.recoveryheroes.app.R
import be.recoveryheroes.app.TrackingService
import java.util.concurrent.Executors

/** One open call with Accept / Decline. Accepting sends a default ETA of 30 min (the driver cannot type). */
class CallDetailScreen(ctx: CarContext, private val call: Call) : Screen(ctx) {
    private val io = Executors.newSingleThreadExecutor()

    override fun onGetTemplate(): Template {
        val pane = Pane.Builder()
            .addRow(Row.Builder().setTitle(carContext.getString(R.string.car_distance, CallModel.distanceLabel(call.distanceKm))).addText(call.vehicle ?: "").build())
            // A pane holds two actions: the two ways to accept. Declining sits in the action strip.
            .addAction(Action.Builder().setTitle(carContext.getString(R.string.car_accept_share)).setOnClickListener { respond("accept", share = true) }.build())
            .addAction(Action.Builder().setTitle(carContext.getString(R.string.car_accept)).setOnClickListener { respond("accept") }.build())
            .build()
        val decline = Action.Builder().setTitle(carContext.getString(R.string.car_decline)).setOnClickListener { respond("decline") }.build()
        return PaneTemplate.Builder(pane).setTitle(carContext.getString(R.string.car_calls_title)).setHeaderAction(Action.BACK)
            .setActionStrip(ActionStrip.Builder().addAction(decline).build()).build()
    }

    private fun respond(action: String, share: Boolean = false) {
        io.execute {
            val msg = try {
                val body = Helpers.respondBody(call.id, action)
                val r = Http.request(carContext, "POST", "/api/hero/respond", body)
                when {
                    r.code != 200 -> R.string.car_failed
                    action == "decline" -> R.string.car_declined
                    r.body.contains("ACCEPTED") -> R.string.car_accepted
                    r.body.contains("TAKEN") -> R.string.car_taken
                    else -> R.string.car_failed
                }
            } catch (e: Exception) {
                R.string.car_failed
            }
            carContext.mainExecutor.execute {
                // Sharing starts only from the explicit "accept + share" choice, and only when the call was really won.
                if (share && msg == R.string.car_accepted) {
                    try { TrackingService.start(carContext, call.id) } catch (e: Exception) { /* no location permission yet */ }
                }
                CarToast.makeText(carContext, msg, CarToast.LENGTH_LONG).show()
                screenManager.pop()
            }
        }
    }
}

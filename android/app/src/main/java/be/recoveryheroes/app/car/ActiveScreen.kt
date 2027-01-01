package be.recoveryheroes.app.car

import android.content.Intent
import android.net.Uri
import androidx.car.app.CarContext
import androidx.car.app.CarToast
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.ActionStrip
import androidx.car.app.model.Pane
import androidx.car.app.model.PaneTemplate
import androidx.car.app.model.Row
import androidx.car.app.model.Template
import be.recoveryheroes.app.Active
import be.recoveryheroes.app.CallModel
import be.recoveryheroes.app.Helpers
import be.recoveryheroes.app.Http
import be.recoveryheroes.app.R
import be.recoveryheroes.app.TrackingService
import java.util.concurrent.Executors

/** Active intervention: navigate to the exact location and share my position (explicit button, stops with the call). */
class ActiveScreen(ctx: CarContext, private val active: Active) : Screen(ctx) {
    override fun onGetTemplate(): Template {
        val pane = Pane.Builder()
            .addRow(Row.Builder().setTitle(carContext.getString(R.string.car_active_title)).addText(active.status).build())
            .addAction(Action.Builder().setTitle(carContext.getString(R.string.car_navigate)).setOnClickListener { navigate() }.build())
            .addAction(Action.Builder().setTitle(carContext.getString(R.string.car_share)).setOnClickListener { share() }.build())
            .build()
        val builder = PaneTemplate.Builder(pane).setTitle(carContext.getString(R.string.car_active_title)).setHeaderAction(Action.BACK)
        if (Helpers.canWithdraw(active.status)) {
            val w = Action.Builder().setTitle(carContext.getString(R.string.car_withdraw)).setOnClickListener { withdraw() }.build()
            builder.setActionStrip(ActionStrip.Builder().addAction(w).build())
        }
        return builder.build()
    }

    private val io = Executors.newSingleThreadExecutor()

    /** "Cannot come after all": only before arrival; the server puts the call back with the other heroes. */
    private fun withdraw() {
        io.execute {
            val msg = try {
                val body = Helpers.respondBody(active.id, "withdraw", reason = "OTHER")
                val r = Http.request(carContext, "POST", "/api/hero/respond", body)
                if (r.code == 200 && r.body.contains("WITHDRAWN")) R.string.car_withdrawn else R.string.car_withdraw_blocked
            } catch (e: Exception) {
                R.string.car_failed
            }
            carContext.mainExecutor.execute {
                CarToast.makeText(carContext, msg, CarToast.LENGTH_LONG).show()
                if (msg == R.string.car_withdrawn) { TrackingService.stop(carContext); screenManager.pop() }
            }
        }
    }

    private fun navigate() {
        try {
            carContext.startCarApp(Intent(CarContext.ACTION_NAVIGATE, Uri.parse(CallModel.navigateUri(active.lat, active.lng))))
        } catch (e: Exception) {
            CarToast.makeText(carContext, R.string.car_failed, CarToast.LENGTH_LONG).show()
        }
    }

    private fun share() {
        try {
            TrackingService.start(carContext, active.id)
            CarToast.makeText(carContext, R.string.car_sharing, CarToast.LENGTH_LONG).show()
        } catch (e: Exception) {
            CarToast.makeText(carContext, R.string.car_failed, CarToast.LENGTH_LONG).show()
        }
    }
}
